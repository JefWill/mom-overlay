use crate::gsi::installer::DEFAULT_GSI_TOKEN;
use crate::vision::roi::{default_rois, NormalizedRoi};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HotkeyConfig {
    pub toggle_mode: String,
    pub toggle_visibility: String,
    pub capture_vision: String,
}

impl Default for HotkeyConfig {
    fn default() -> Self {
        Self {
            toggle_mode: "Alt+O".to_string(),
            toggle_visibility: "Alt+H".to_string(),
            capture_vision: "F8".to_string(),
        }
    }
}

fn default_gsi_token() -> String {
    DEFAULT_GSI_TOKEN.to_string()
}

fn default_gsi_timeout_secs() -> u64 {
    45
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppConfig {
    pub gsi_port: u16,
    #[serde(default = "default_gsi_token")]
    pub gsi_token: String,
    #[serde(default = "default_gsi_timeout_secs")]
    pub gsi_timeout_secs: u64,
    pub opacity: f32,
    pub anchor_side: String,
    pub dota_path: Option<String>,
    pub hotkeys: HotkeyConfig,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            gsi_port: 4099,
            gsi_token: default_gsi_token(),
            gsi_timeout_secs: default_gsi_timeout_secs(),
            opacity: 0.92,
            anchor_side: "left".to_string(),
            dota_path: None,
            hotkeys: HotkeyConfig::default(),
        }
    }
}

impl AppConfig {
    /// Retorna o token GSI efetivo compartilhado por servidor, preview e instalador `.cfg`.
    pub fn effective_gsi_token(&self) -> &str {
        let trimmed = self.gsi_token.trim();
        if trimmed.is_empty() {
            DEFAULT_GSI_TOKEN
        } else {
            trimmed
        }
    }
}

pub fn config_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Falha ao resolver pasta AppData: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao criar pasta AppData: {e}"))?;
    Ok(dir.join("config.json"))
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let Ok(path) = config_file_path(app) else {
        return AppConfig::default();
    };
    match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_default(),
        Err(_) => AppConfig::default(),
    }
}

pub fn save_config(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let path = config_file_path(app)?;
    let serialized = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Falha ao serializar config.json: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Falha ao salvar config.json: {e}"))
}

pub fn rois_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Falha ao resolver pasta AppData: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao criar pasta AppData: {e}"))?;
    Ok(dir.join("rois.json"))
}

pub fn load_rois(app: &AppHandle) -> Vec<NormalizedRoi> {
    let Ok(path) = rois_file_path(app) else {
        return default_rois();
    };
    match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<Vec<NormalizedRoi>>(&raw)
            .ok()
            .filter(|list| !list.is_empty())
            .unwrap_or_else(default_rois),
        Err(_) => default_rois(),
    }
}

pub fn save_rois(app: &AppHandle, rois: &[NormalizedRoi]) -> Result<(), String> {
    let path = rois_file_path(app)?;
    let serialized = serde_json::to_string_pretty(rois)
        .map_err(|e| format!("Falha ao serializar rois.json: {e}"))?;
    fs::write(&path, serialized).map_err(|e| format!("Falha ao salvar rois.json: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_config_roundtrip_json() {
        let cfg = AppConfig {
            gsi_port: 4100,
            gsi_token: "custom_token".to_string(),
            gsi_timeout_secs: 60,
            opacity: 0.85,
            anchor_side: "right".to_string(),
            dota_path: Some(r"C:\Steam\dota 2 beta".to_string()),
            hotkeys: HotkeyConfig::default(),
        };
        let json = serde_json::to_string(&cfg).expect("serializar AppConfig");
        let parsed: AppConfig = serde_json::from_str(&json).expect("desserializar AppConfig");
        assert_eq!(parsed.gsi_port, 4100);
        assert_eq!(parsed.gsi_token, "custom_token");
        assert_eq!(parsed.gsi_timeout_secs, 60);
        assert!((parsed.opacity - 0.85).abs() < f32::EPSILON);
        assert_eq!(parsed.anchor_side, "right");
        assert_eq!(parsed.dota_path.as_deref(), Some(r"C:\Steam\dota 2 beta"));
        assert_eq!(parsed.hotkeys.toggle_mode, "Alt+O");
        assert_eq!(parsed.hotkeys.toggle_visibility, "Alt+H");
        assert_eq!(parsed.hotkeys.capture_vision, "F8");
    }

    #[test]
    fn app_config_backward_compatible_defaults() {
        let legacy = r#"{
            "gsi_port": 4099,
            "opacity": 0.9,
            "anchor_side": "left",
            "dota_path": null,
            "hotkeys": {
                "toggle_mode": "Alt+O",
                "toggle_visibility": "Alt+H",
                "capture_vision": "F8"
            }
        }"#;
        let parsed: AppConfig = serde_json::from_str(legacy).expect("config legado");
        assert_eq!(parsed.gsi_token, DEFAULT_GSI_TOKEN);
        assert_eq!(parsed.gsi_timeout_secs, 45);
    }

    #[test]
    fn rois_roundtrip_json() {
        let rois = default_rois();
        let json = serde_json::to_string(&rois).expect("serializar ROIs");
        let parsed: Vec<NormalizedRoi> =
            serde_json::from_str(&json).expect("desserializar ROIs");
        assert_eq!(parsed.len(), rois.len());
        assert_eq!(parsed[0].id, "souvenir_draft");
        assert_eq!(parsed[1].id, "shop_shelf");
        assert_eq!(parsed[2].id, "eldritch_panel");
        assert!((parsed[0].width - rois[0].width).abs() < f32::EPSILON);
    }
}
