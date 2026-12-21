use crate::gsi::models::{GsiPayload, GsiSnapshot};
use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use chrono::Utc;
use std::net::SocketAddr;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use tracing::{info, warn};

#[derive(Clone)]
pub struct GsiServerState {
    pub app: AppHandle,
    pub latest: Arc<Mutex<GsiSnapshot>>,
}

pub fn spawn_gsi_server(app: AppHandle, port: u16, latest: Arc<Mutex<GsiSnapshot>>) {
    let state = GsiServerState { app, latest };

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
    let raw_json = serde_json::to_string_pretty(&raw_value).unwrap_or_default();
    let payload: GsiPayload = match serde_json::from_value(raw_value) {
        Ok(p) => p,
        Err(err) => {
            warn!("Payload GSI parcialmente incompatível: {err}");
            GsiPayload::default()
        }
    };

    let now_iso = Utc::now().to_rfc3339();
    let next_snapshot = payload.to_snapshot(raw_json, now_iso);

    let (hero_changed, gold_changed, items_changed, life_changed) = {
        let mut guard = state.latest.lock().unwrap_or_else(|e| e.into_inner());
        let prev = guard.clone();

        let hero_changed = prev.hero_gsi_name != next_snapshot.hero_gsi_name;
        let gold_changed = prev.gold != next_snapshot.gold;
        let items_changed = prev.inventory_items != next_snapshot.inventory_items;
        let life_changed = prev.alive != next_snapshot.alive;

        *guard = next_snapshot.clone();
        (hero_changed, gold_changed, items_changed, life_changed)
    };

    // Emite snapshot completo e eventos granulares para reação imediata no frontend
    let _ = state.app.emit("gsi:update", &next_snapshot);

    if hero_changed {
        let _ = state
            .app
            .emit("gsi:hero_changed", &next_snapshot.hero_gsi_name);
    }
    if gold_changed {
        let _ = state.app.emit("gsi:gold_changed", next_snapshot.gold);
    }
    if items_changed {
        let _ = state
            .app
            .emit("gsi:item_changed", &next_snapshot.inventory_items);
    }
    if life_changed {
        let _ = state.app.emit("gsi:life_changed", next_snapshot.alive);
    }

    StatusCode::OK
}
