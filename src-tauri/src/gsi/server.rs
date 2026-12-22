use crate::gsi::models::{redact_gsi_value, GsiPayload, GsiSnapshot};
use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use chrono::Utc;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tracing::{info, warn};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum GsiIngestError {
    MalformedPayload(String),
    InvalidToken,
}

#[derive(Debug, Clone)]
pub struct GsiUpdateOutcome {
    pub snapshot: GsiSnapshot,
    pub hero_changed: bool,
    pub gold_changed: bool,
    pub items_changed: bool,
    pub life_changed: bool,
}

/// Estado endurecido da GSI: valida token, preserva o último snapshot bom
/// em payloads inválidos e expira a conexão após timeout sem heartbeat válido.
pub struct GsiStore {
    snapshot: GsiSnapshot,
    last_valid_received_at: Option<Instant>,
    last_redacted_debug_json: Option<String>,
    last_ingame_redacted_debug_json: Option<String>,
    expected_token: String,
    timeout: Duration,
}

impl GsiStore {
    pub fn new(expected_token: String, timeout: Duration) -> Self {
        Self {
            snapshot: GsiSnapshot::default(),
            last_valid_received_at: None,
            last_redacted_debug_json: None,
            last_ingame_redacted_debug_json: None,
            expected_token,
            timeout,
        }
    }

    pub fn update_policy(&mut self, expected_token: String, timeout: Duration) {
        self.expected_token = expected_token;
        self.timeout = timeout;
    }

    pub fn ingest_value(
        &mut self,
        raw_value: serde_json::Value,
        now: Instant,
        now_iso: String,
    ) -> Result<GsiUpdateOutcome, GsiIngestError> {
        if !raw_value.is_object() {
            return Err(GsiIngestError::MalformedPayload(
                "Payload GSI raiz precisa ser um objeto JSON.".to_string(),
            ));
        }

        let payload: GsiPayload = serde_json::from_value(raw_value.clone())
            .map_err(|err| GsiIngestError::MalformedPayload(err.to_string()))?;

        let provided_token = payload.auth.as_ref().and_then(|a| a.token.as_deref());
        if provided_token != Some(self.expected_token.as_str()) {
            return Err(GsiIngestError::InvalidToken);
        }

        let next_snapshot = payload.to_snapshot(now_iso);
        let prev = &self.snapshot;

        let outcome = GsiUpdateOutcome {
            hero_changed: prev.hero_gsi_name != next_snapshot.hero_gsi_name,
            gold_changed: prev.gold != next_snapshot.gold,
            items_changed: prev.inventory_items != next_snapshot.inventory_items,
            life_changed: prev.alive != next_snapshot.alive,
            snapshot: next_snapshot.clone(),
        };

        let is_ingame_payload =
            next_snapshot.hero_gsi_name.is_some() || !next_snapshot.inventory_items.is_empty();

        self.snapshot = next_snapshot;
        self.last_valid_received_at = Some(now);
        let redacted = serde_json::to_string_pretty(&redact_gsi_value(&raw_value)).ok();
        self.last_redacted_debug_json = redacted.clone();
        if is_ingame_payload {
            self.last_ingame_redacted_debug_json = redacted;
        }

        Ok(outcome)
    }

    pub fn expire_if_needed(&mut self, now: Instant) -> Option<GsiSnapshot> {
        if !self.snapshot.connected {
            return None;
        }
        let last = self.last_valid_received_at?;
        if now.saturating_duration_since(last) > self.timeout {
            self.snapshot.connected = false;
            self.snapshot.stale = true;
            self.snapshot.disconnected_reason = Some(format!(
                "Conexão GSI expirada (sem heartbeat válido há mais de {}s).",
                self.timeout.as_secs()
            ));
            return Some(self.snapshot.clone());
        }
        None
    }

    pub fn current_snapshot(&mut self, now: Instant) -> GsiSnapshot {
        let _ = self.expire_if_needed(now);
        self.snapshot.clone()
    }

    pub fn redacted_debug_json(&self) -> Option<String> {
        self.last_ingame_redacted_debug_json
            .clone()
            .or_else(|| self.last_redacted_debug_json.clone())
    }
}

#[derive(Clone)]
pub struct GsiServerState {
    pub app: AppHandle,
    pub store: Arc<Mutex<GsiStore>>,
}

pub fn spawn_gsi_server(app: AppHandle, port: u16, store: Arc<Mutex<GsiStore>>) {
    let state = GsiServerState {
        app: app.clone(),
        store: Arc::clone(&store),
    };

    // Tarefa leve para expirar conexão caso o Dota 2 pare de enviar heartbeat
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(5));
        loop {
            interval.tick().await;
            let expired_snapshot = {
                let mut guard = store.lock().unwrap_or_else(|e| e.into_inner());
                guard.expire_if_needed(Instant::now())
            };
            if let Some(snap) = expired_snapshot {
                warn!("GSI marcada como expirada/desconectada por timeout.");
                let _ = app.emit("gsi:update", &snap);
            }
        }
    });

    tauri::async_runtime::spawn(async move {
        let router = Router::new()
            .route("/", post(handle_gsi_post))
            .route("/health", get(handle_health))
            .with_state(state);

        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        match tokio::net::TcpListener::bind(addr).await {
            Ok(listener) => {
                info!("Servidor GSI local escutando em http://{addr}");
                if let Err(err) = axum::serve(listener, router).await {
                    warn!("Servidor GSI encerrado com erro: {err}");
                }
            }
            Err(err) => {
                warn!("Falha ao iniciar servidor GSI em {addr}: {err}");
            }
        }
    });
}

async fn handle_health() -> &'static str {
    "OK - Midway of Madness GSI Server"
}

async fn handle_gsi_post(
    State(state): State<GsiServerState>,
    Json(raw_value): Json<serde_json::Value>,
) -> StatusCode {
    let now = Instant::now();
    let now_iso = Utc::now().to_rfc3339();

    let result = {
        let mut guard = state.store.lock().unwrap_or_else(|e| e.into_inner());
        guard.ingest_value(raw_value, now, now_iso)
    };

    let outcome = match result {
        Ok(o) => o,
        Err(GsiIngestError::InvalidToken) => {
            warn!("Payload GSI rejeitado: auth.token ausente ou inválido.");
            return StatusCode::UNAUTHORIZED;
        }
        Err(GsiIngestError::MalformedPayload(err)) => {
            warn!("Payload GSI malformado rejeitado (snapshot preservado): {err}");
            return StatusCode::BAD_REQUEST;
        }
    };

    let _ = state.app.emit("gsi:update", &outcome.snapshot);

    if outcome.hero_changed {
        let _ = state
            .app
            .emit("gsi:hero_changed", &outcome.snapshot.hero_gsi_name);
    }
    if outcome.gold_changed {
        let _ = state.app.emit("gsi:gold_changed", outcome.snapshot.gold);
    }
    if outcome.items_changed {
        let _ = state
            .app
            .emit("gsi:item_changed", &outcome.snapshot.inventory_items);
    }
    if outcome.life_changed {
        let _ = state.app.emit("gsi:life_changed", outcome.snapshot.alive);
    }

    StatusCode::OK
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_payload(token: &str, gold: u32) -> serde_json::Value {
        serde_json::json!({
            "auth": { "token": token },
            "player": { "steamid": "76561198000000000", "gold": gold },
            "hero": { "name": "npc_dota_hero_largo", "level": 10, "alive": true },
            "items": { "slot0": { "name": "item_kaya" } }
        })
    }

    #[test]
    fn accepts_valid_payload_and_redacts_debug_json() {
        let mut store = GsiStore::new("expected_tok".to_string(), Duration::from_secs(30));
        let now = Instant::now();

        let outcome = store
            .ingest_value(valid_payload("expected_tok", 1250), now, "2026-12-20T00:00:00Z".to_string())
            .expect("deve aceitar payload válido");

        assert!(outcome.snapshot.connected);
        assert!(!outcome.snapshot.stale);
        assert_eq!(outcome.snapshot.gold, 1250);
        assert!(outcome.hero_changed);
        assert!(outcome.gold_changed);

        let debug = store.redacted_debug_json().expect("deve existir debug redigido");
        assert!(!debug.contains("expected_tok"));
        assert!(!debug.contains("76561198000000000"));
        assert!(debug.contains("[REDACTED]"));
    }

    #[test]
    fn rejects_missing_or_wrong_token_preserving_previous_snapshot() {
        let mut store = GsiStore::new("expected_tok".to_string(), Duration::from_secs(30));
        let now = Instant::now();

        store
            .ingest_value(valid_payload("expected_tok", 1500), now, "t1".to_string())
            .unwrap();

        let missing_tok = serde_json::json!({ "player": { "gold": 1 } });
        assert_eq!(
            store.ingest_value(missing_tok, now, "t2".to_string()).unwrap_err(),
            GsiIngestError::InvalidToken
        );

        assert_eq!(
            store
                .ingest_value(valid_payload("wrong_tok", 2), now, "t3".to_string())
                .unwrap_err(),
            GsiIngestError::InvalidToken
        );

        let current = store.current_snapshot(now);
        assert_eq!(current.gold, 1500);
        assert!(current.connected);
    }

    #[test]
    fn rejects_malformed_payload_preserving_previous_snapshot() {
        let mut store = GsiStore::new("expected_tok".to_string(), Duration::from_secs(30));
        let now = Instant::now();

        store
            .ingest_value(valid_payload("expected_tok", 1777), now, "t1".to_string())
            .unwrap();

        let bad_type = serde_json::json!({
            "auth": { "token": "expected_tok" },
            "player": { "gold": "not_a_number" }
        });
        assert!(matches!(
            store.ingest_value(bad_type, now, "t2".to_string()),
            Err(GsiIngestError::MalformedPayload(_))
        ));

        let non_object = serde_json::json!(["bad", 123]);
        assert!(matches!(
            store.ingest_value(non_object, now, "t3".to_string()),
            Err(GsiIngestError::MalformedPayload(_))
        ));

        let current = store.current_snapshot(now);
        assert_eq!(current.gold, 1777);
        assert_eq!(current.hero_gsi_name.as_deref(), Some("npc_dota_hero_largo"));
    }

    #[test]
    fn expires_connection_after_timeout_without_heartbeat() {
        let mut store = GsiStore::new("expected_tok".to_string(), Duration::from_secs(10));
        let t0 = Instant::now();

        store
            .ingest_value(valid_payload("expected_tok", 900), t0, "t0".to_string())
            .unwrap();

        // Ainda fresca dentro do timeout
        assert!(store.expire_if_needed(t0 + Duration::from_secs(9)).is_none());
        assert!(store.current_snapshot(t0 + Duration::from_secs(9)).connected);

        // Após expirar
        let expired = store
            .expire_if_needed(t0 + Duration::from_secs(11))
            .expect("deve expirar após timeout");
        assert!(!expired.connected);
        assert!(expired.stale);
        assert!(expired.disconnected_reason.is_some());
    }

    #[test]
    fn custom_token_matches_cfg_installer_preview_and_rejects_default() {
        use crate::gsi::installer::{build_gsi_cfg_content, install_gsi_cfg, DEFAULT_GSI_TOKEN};
        use crate::storage::AppConfig;

        let cfg = AppConfig {
            gsi_port: 4155,
            gsi_token: "  tok_custom_end_to_end  ".to_string(),
            ..AppConfig::default()
        };
        let effective = cfg.effective_gsi_token();
        assert_eq!(effective, "tok_custom_end_to_end");

        let preview = build_gsi_cfg_content(cfg.gsi_port, effective);
        let temp_root = std::env::temp_dir().join(format!(
            "mom_overlay_gsi_e2e_{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&temp_root);
        let install = install_gsi_cfg(temp_root.to_str(), cfg.gsi_port, effective);
        assert!(install.success);
        let installed_text =
            std::fs::read_to_string(install.installed_path.expect("path")).expect("read cfg");
        let _ = std::fs::remove_dir_all(&temp_root);

        assert_eq!(preview, installed_text);
        assert!(installed_text.contains("\"token\"         \"tok_custom_end_to_end\""));
        assert!(!installed_text.contains(DEFAULT_GSI_TOKEN));

        let mut store = GsiStore::new(effective.to_string(), Duration::from_secs(30));
        let now = Instant::now();
        assert_eq!(
            store
                .ingest_value(valid_payload(DEFAULT_GSI_TOKEN, 100), now, "t0".to_string())
                .unwrap_err(),
            GsiIngestError::InvalidToken
        );
        let ok = store
            .ingest_value(valid_payload(effective, 2222), now, "t1".to_string())
            .expect("servidor deve aceitar o mesmo token efetivo do preview e instalador");
        assert_eq!(ok.snapshot.gold, 2222);
    }

    #[test]
    fn preserves_ingame_debug_json_when_menu_packet_arrives() {
        let mut store = GsiStore::new("expected_tok".to_string(), Duration::from_secs(30));
        let now = Instant::now();

        store
            .ingest_value(valid_payload("expected_tok", 1348), now, "t1".to_string())
            .unwrap();

        let menu_payload = serde_json::json!({
            "auth": { "token": "expected_tok" },
            "player": { "steamid": "76561198000000000", "activity": "menu" }
        });
        store
            .ingest_value(menu_payload, now + Duration::from_secs(2), "t2".to_string())
            .unwrap();

        let debug = store.redacted_debug_json().expect("debug preservado");
        assert!(debug.contains("npc_dota_hero_largo"));
        assert!(debug.contains("item_kaya"));
        assert!(!debug.contains("expected_tok"));
        assert!(!debug.contains("76561198000000000"));
    }
}
