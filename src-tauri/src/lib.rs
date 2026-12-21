pub mod gsi;
pub mod storage;
pub mod vision;
pub mod window;

use gsi::installer::{build_gsi_cfg_content, detect_dota2_root, install_gsi_cfg, GsiInstallResult};
use gsi::models::GsiSnapshot;
use gsi::server::spawn_gsi_server;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use storage::{load_config, load_rois, save_config, save_rois, AppConfig};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tracing::{info, warn};
use vision::roi::NormalizedRoi;
use vision::{run_on_demand_scan, VisionScanResult};
use window::{
    apply_click_through, apply_window_anchor, set_overlay_visibility, OverlayWindowState,
};

pub struct SharedAppState {
    pub window_state: Mutex<OverlayWindowState>,
    pub gsi_latest: Arc<Mutex<GsiSnapshot>>,
    pub config: Mutex<AppConfig>,
    pub rois: Mutex<Vec<NormalizedRoi>>,
}

fn resolve_templates_dir(app: &AppHandle) -> PathBuf {
    if let Ok(app_dir) = app.path().app_data_dir() {
        let local_templates = app_dir.join("templates");
        if local_templates.exists() {
            return local_templates;
        }
    }
    PathBuf::from("templates")
}

#[tauri::command]
fn get_window_state(state: State<'_, SharedAppState>) -> OverlayWindowState {
    state
        .window_state
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn set_click_through(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    enabled: bool,
) -> Result<OverlayWindowState, String> {
    let win = app
        .get_webview_window("main")
        .ok_or_else(|| "Janela principal não encontrada".to_string())?;
    apply_click_through(&win, enabled)?;

    let next = {
        let mut guard = state.window_state.lock().unwrap_or_else(|e| e.into_inner());
        guard.click_through = enabled;
        guard.clone()
    };

    let _ = app.emit("overlay:mode_changed", &next);
    Ok(next)
}

#[tauri::command]
fn toggle_click_through(
    app: AppHandle,
    state: State<'_, SharedAppState>,
) -> Result<OverlayWindowState, String> {
    let next_enabled = {
        let guard = state.window_state.lock().unwrap_or_else(|e| e.into_inner());
        !guard.click_through
    };
    set_click_through(app, state, next_enabled)
}

#[tauri::command]
fn get_gsi_snapshot(state: State<'_, SharedAppState>) -> GsiSnapshot {
    state
        .gsi_latest
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn get_app_config(state: State<'_, SharedAppState>) -> AppConfig {
    state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn update_app_config(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    next_config: AppConfig,
) -> Result<AppConfig, String> {
    save_config(&app, &next_config)?;
    let anchor_changed = {
        let mut guard = state.config.lock().unwrap_or_else(|e| e.into_inner());
        let changed = guard.anchor_side != next_config.anchor_side;
        *guard = next_config.clone();
        changed
    };
    if anchor_changed {
        if let Some(win) = app.get_webview_window("main") {
            let _ = apply_window_anchor(&win, &next_config.anchor_side);
        }
    }
    Ok(next_config)
}

#[tauri::command]
fn preview_gsi_cfg(state: State<'_, SharedAppState>) -> String {
    let port = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .gsi_port;
    build_gsi_cfg_content(port)
}

#[tauri::command]
fn auto_detect_dota_path() -> Option<String> {
    detect_dota2_root().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn run_gsi_installer(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    custom_path: Option<String>,
) -> GsiInstallResult {
    let port = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .gsi_port;
    let result = install_gsi_cfg(custom_path.as_deref(), port);

    if result.success {
        if let Some(ref p) = custom_path {
            let mut guard = state.config.lock().unwrap_or_else(|e| e.into_inner());
            guard.dota_path = Some(p.clone());
            let _ = save_config(&app, &guard);
        }
    }

    result
}

#[tauri::command]
fn get_vision_rois(state: State<'_, SharedAppState>) -> Vec<NormalizedRoi> {
    state
        .rois
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
fn update_vision_rois(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    rois: Vec<NormalizedRoi>,
) -> Result<Vec<NormalizedRoi>, String> {
    save_rois(&app, &rois)?;
    let mut guard = state.rois.lock().unwrap_or_else(|e| e.into_inner());
    *guard = rois.clone();
    Ok(rois)
}

#[tauri::command]
fn run_vision_scan(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    custom_rois: Option<Vec<NormalizedRoi>>,
) -> VisionScanResult {
    let rois = custom_rois.unwrap_or_else(|| {
        state
            .rois
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    });
    let templates_dir = resolve_templates_dir(&app);
    let result = run_on_demand_scan(&rois, &templates_dir);
    let _ = app.emit("vision:scan_completed", &result);
    result
}

fn register_global_hotkeys(app: &AppHandle, config: &AppConfig) {
    let toggle_mode_key = config.hotkeys.toggle_mode.clone();
    let toggle_vis_key = config.hotkeys.toggle_visibility.clone();
    let vision_key = config.hotkeys.capture_vision.clone();

    if let Err(err) = app
        .global_shortcut()
        .on_shortcut(toggle_mode_key.as_str(), move |app_handle, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let state = app_handle.state::<SharedAppState>();
                let next_enabled = {
                    let guard = state.window_state.lock().unwrap_or_else(|e| e.into_inner());
                    !guard.click_through
                };
                if let Some(win) = app_handle.get_webview_window("main") {
                    if apply_click_through(&win, next_enabled).is_ok() {
                        let next = {
                            let mut guard =
                                state.window_state.lock().unwrap_or_else(|e| e.into_inner());
                            guard.click_through = next_enabled;
                            guard.clone()
                        };
                        let _ = app_handle.emit("overlay:mode_changed", &next);
                    }
                }
            }
        })
    {
        warn!("Falha ao registrar atalho {toggle_mode_key}: {err}");
    }

    if let Err(err) = app
        .global_shortcut()
        .on_shortcut(toggle_vis_key.as_str(), move |app_handle, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let state = app_handle.state::<SharedAppState>();
                let next_visible = {
                    let mut guard = state.window_state.lock().unwrap_or_else(|e| e.into_inner());
                    guard.visible = !guard.visible;
                    guard.visible
                };
                if let Err(e) = set_overlay_visibility(app_handle, next_visible) {
                    warn!("Falha ao alternar visibilidade: {e}");
                }
            }
        })
    {
        warn!("Falha ao registrar atalho {toggle_vis_key}: {err}");
    }

    // F8: dispara captura sob demanda em thread dedicada para zero impacto no jogo
    if let Err(err) = app
        .global_shortcut()
        .on_shortcut(vision_key.as_str(), move |app_handle, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                info!("Captura sob demanda (F8) disparada");
                let handle = app_handle.clone();
                let state = app_handle.state::<SharedAppState>();
                let rois = state
                    .rois
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .clone();
                let templates_dir = resolve_templates_dir(&handle);

                tauri::async_runtime::spawn_blocking(move || {
                    let result = run_on_demand_scan(&rois, &templates_dir);
                    let _ = handle.emit("vision:scan_completed", &result);
                });
            }
        })
    {
        warn!("Falha ao registrar atalho {vision_key}: {err}");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt().with_env_filter("info").init();

    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let config = load_config(&handle);
            let gsi_port = config.gsi_port;
            let gsi_latest = Arc::new(Mutex::new(GsiSnapshot::default()));

            app.manage(SharedAppState {
                window_state: Mutex::new(OverlayWindowState::default()),
                gsi_latest: Arc::clone(&gsi_latest),
                config: Mutex::new(config.clone()),
                rois: Mutex::new(load_rois(&handle)),
            });

            if let Some(win) = app.get_webview_window("main") {
                let _ = apply_window_anchor(&win, &config.anchor_side);
            }

            spawn_gsi_server(handle.clone(), gsi_port, gsi_latest);
            register_global_hotkeys(&handle, &config);

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_window_state,
            set_click_through,
            toggle_click_through,
            get_gsi_snapshot,
            get_app_config,
            update_app_config,
            preview_gsi_cfg,
            auto_detect_dota_path,
            run_gsi_installer,
            get_vision_rois,
            update_vision_rois,
            run_vision_scan
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao executar aplicação Tauri MoM Overlay");
}
