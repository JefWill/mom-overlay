use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Payload oficial do Dota 2 Game State Integration (GSI).
/// Todos os campos são opcionais porque o Dota 2 omite blocos no menu principal
/// ou em modos customizados como Dark Carnival / Midway of Madness.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiPayload {
    pub provider: Option<GsiProvider>,
    pub map: Option<GsiMap>,
    pub player: Option<GsiPlayer>,
    pub hero: Option<GsiHero>,
    pub abilities: Option<BTreeMap<String, GsiAbility>>,
    pub items: Option<BTreeMap<String, GsiItem>>,
    pub auth: Option<GsiAuth>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiAuth {
    pub token: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiProvider {
    pub name: Option<String>,
    pub appid: Option<u32>,
    pub version: Option<u32>,
    pub timestamp: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiMap {
    pub name: Option<String>,
    pub matchid: Option<String>,
    pub game_time: Option<i64>,
    pub clock_time: Option<i64>,
    pub daytime: Option<bool>,
    pub nightstalker_night: Option<bool>,
    pub game_state: Option<String>,
    pub paused: Option<bool>,
    pub win_team: Option<String>,
    pub customgamename: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiPlayer {
    pub steamid: Option<String>,
    pub name: Option<String>,
    pub activity: Option<String>,
    pub kills: Option<u32>,
    pub deaths: Option<u32>,
    pub assists: Option<u32>,
    pub last_hits: Option<u32>,
    pub denies: Option<u32>,
    pub gold: Option<u32>,
    pub gold_reliable: Option<u32>,
    pub gold_unreliable: Option<u32>,
    pub gpm: Option<u32>,
    pub xpm: Option<u32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiHero {
    pub id: Option<u32>,
    pub name: Option<String>,
    pub level: Option<u32>,
    pub xp: Option<u32>,
    pub alive: Option<bool>,
    pub respawn_seconds: Option<u32>,
    pub buyback_cost: Option<u32>,
    pub buyback_cooldown: Option<u32>,
    pub health: Option<u32>,
    pub max_health: Option<u32>,
    pub health_percent: Option<u32>,
    pub mana: Option<u32>,
    pub max_mana: Option<u32>,
    pub mana_percent: Option<u32>,
    pub aghanims_scepter: Option<bool>,
    pub aghanims_shard: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiAbility {
    pub name: Option<String>,
    pub level: Option<u32>,
    pub can_cast: Option<bool>,
    pub passive: Option<bool>,
    pub ability_active: Option<bool>,
    pub cooldown: Option<f32>,
    pub ultimate: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiItem {
    pub name: Option<String>,
    pub purchaser: Option<i32>,
    pub item_level: Option<u32>,
    pub can_cast: Option<bool>,
    pub cooldown: Option<f32>,
    pub passive: Option<bool>,
    pub charges: Option<u32>,
}

/// Snapshot normalizado enviado ao frontend a cada atualização válida da GSI.
/// Não transporta payload bruto (`raw_json`) nem identificadores sensíveis.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GsiSnapshot {
    pub connected: bool,
    pub stale: bool,
    pub disconnected_reason: Option<String>,
    pub last_received_iso: Option<String>,
    pub hero_gsi_name: Option<String>,
    pub hero_level: u32,
    pub alive: bool,
    pub health: u32,
    pub max_health: u32,
    pub gold: u32,
    pub clock_time: i64,
    pub custom_game_name: Option<String>,
    pub inventory_items: Vec<String>,
    pub has_scepter: bool,
    pub has_shard: bool,
}

/// Remove recursivamente campos sensíveis (token, steamid, accountid) de um JSON para debug local.
pub fn redact_gsi_value(value: &serde_json::Value) -> serde_json::Value {
    match value {
        serde_json::Value::Object(map) => {
            let redacted = map
                .iter()
                .map(|(k, v)| {
                    let lower = k.to_lowercase();
                    if matches!(lower.as_str(), "token" | "steamid" | "accountid" | "steam_id") {
                        (k.clone(), serde_json::Value::String("[REDACTED]".to_string()))
                    } else {
                        (k.clone(), redact_gsi_value(v))
                    }
                })
                .collect();
            serde_json::Value::Object(redacted)
        }
        serde_json::Value::Array(items) => {
            serde_json::Value::Array(items.iter().map(redact_gsi_value).collect())
        }
        other => other.clone(),
    }
}

impl GsiPayload {
    /// Extrai lista ordenada de itens não vazios no inventário/mochila/stash.
    pub fn extract_item_names(&self) -> Vec<String> {
        let Some(items) = &self.items else {
            return Vec::new();
        };

        items
            .values()
            .filter_map(|item| item.name.as_ref())
            .filter(|name| !name.is_empty() && name.as_str() != "empty")
            .cloned()
            .collect()
    }

    pub fn to_snapshot(&self, timestamp_iso: String) -> GsiSnapshot {
        let hero = self.hero.as_ref();
        let player = self.player.as_ref();
        let map = self.map.as_ref();

        GsiSnapshot {
            connected: true,
            stale: false,
            disconnected_reason: None,
            last_received_iso: Some(timestamp_iso),
            hero_gsi_name: hero.and_then(|h| h.name.clone()),
            hero_level: hero.and_then(|h| h.level).unwrap_or(0),
            alive: hero.and_then(|h| h.alive).unwrap_or(true),
            health: hero.and_then(|h| h.health).unwrap_or(0),
            max_health: hero.and_then(|h| h.max_health).unwrap_or(0),
            gold: player.and_then(|p| p.gold).unwrap_or(0),
            clock_time: map.and_then(|m| m.clock_time).unwrap_or(0),
            custom_game_name: map.and_then(|m| m.customgamename.clone()),
            inventory_items: self.extract_item_names(),
            has_scepter: hero.and_then(|h| h.aghanims_scepter).unwrap_or(false),
            has_shard: hero.and_then(|h| h.aghanims_shard).unwrap_or(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_gsi_payload_and_builds_snapshot() {
        let raw = r#"{
            "auth": { "token": "secret_tok" },
            "map": { "clock_time": 420, "customgamename": "Midway of Madness" },
            "player": { "steamid": "76561198000000000", "gold": 1450 },
            "hero": {
                "name": "npc_dota_hero_largo",
                "level": 12,
                "alive": true,
                "health": 1650,
                "max_health": 1800,
                "aghanims_scepter": true,
                "aghanims_shard": false
            },
            "items": {
                "slot0": { "name": "item_kaya" },
                "slot1": { "name": "empty" },
                "slot2": { "name": "" },
                "slot3": { "name": "item_blink" }
            }
        }"#;

        let payload: GsiPayload = serde_json::from_str(raw).expect("desserializar GsiPayload");
        assert_eq!(payload.extract_item_names(), vec!["item_kaya", "item_blink"]);

        let snap = payload.to_snapshot("2026-12-20T18:00:00Z".to_string());
        assert!(snap.connected);
        assert!(!snap.stale);
        assert!(snap.disconnected_reason.is_none());
        assert_eq!(snap.hero_gsi_name.as_deref(), Some("npc_dota_hero_largo"));
        assert_eq!(snap.hero_level, 12);
        assert!(snap.alive);
        assert_eq!(snap.health, 1650);
        assert_eq!(snap.max_health, 1800);
        assert_eq!(snap.gold, 1450);
        assert_eq!(snap.clock_time, 420);
        assert_eq!(snap.custom_game_name.as_deref(), Some("Midway of Madness"));
        assert_eq!(snap.inventory_items, vec!["item_kaya", "item_blink"]);
        assert!(snap.has_scepter);
        assert!(!snap.has_shard);
    }

    #[test]
    fn handles_empty_payload_defaults() {
        let payload: GsiPayload = serde_json::from_str("{}").expect("payload vazio");
        assert!(payload.extract_item_names().is_empty());
        let snap = payload.to_snapshot("now".to_string());
        assert!(snap.connected);
        assert!(!snap.stale);
        assert!(snap.alive);
        assert_eq!(snap.gold, 0);
        assert_eq!(snap.hero_level, 0);
        assert!(snap.hero_gsi_name.is_none());
    }

    #[test]
    fn redacts_sensitive_fields_recursively() {
        let raw = serde_json::json!({
            "auth": { "token": "mom_overlay_local_v1" },
            "player": { "steamid": "76561198000000000", "accountid": "12345", "gold": 900 }
        });
        let redacted = redact_gsi_value(&raw);
        assert_eq!(redacted["auth"]["token"], "[REDACTED]");
        assert_eq!(redacted["player"]["steamid"], "[REDACTED]");
        assert_eq!(redacted["player"]["accountid"], "[REDACTED]");
        assert_eq!(redacted["player"]["gold"], 900);
    }
}
