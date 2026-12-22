pub mod gsi;
pub mod storage;
pub mod vision;
pub mod window;

use gsi::installer::{
    build_gsi_cfg_content, detect_dota2_root, install_gsi_cfg, GsiInstallResult,
};
use gsi::models::GsiSnapshot;
use gsi::server::{spawn_gsi_server, GsiStore};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use storage::{load_config, load_rois, save_config, save_rois, AppConfig};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tracing::{info, warn};
use vision::matcher::{inspect_templates_dir, TemplatesDiagnostics};
use vision::roi::NormalizedRoi;
use vision::{
    busy_scan_result, clean_display_path, run_on_demand_scan, VisionCoordinator, VisionScanResult,
};
use window::{
    apply_click_through, apply_compact_mode, apply_window_anchor, set_overlay_visibility,
    OverlayWindowState,
};

pub struct SharedAppState {
    pub window_state: Mutex<OverlayWindowState>,
    pub gsi_store: Arc<Mutex<GsiStore>>,
    pub config: Mutex<AppConfig>,
    pub rois: Mutex<Vec<NormalizedRoi>>,
    pub vision_coordinator: Arc<VisionCoordinator>,
}

/// Resolve templates priorizando override do usuário (`app_data_dir/templates`) quando houver
/// pelo menos 1 template válido, depois recurso empacotado (`resource_dir/templates`),
/// e por fim caminhos relativos de desenvolvimento.
fn resolve_templates_with_diagnostics(app: &AppHandle) -> (PathBuf, TemplatesDiagnostics) {
    let override_dir = app
        .path()
        .app_data_dir()
        .ok()
        .map(|d| d.join("templates"));
    let bundled_dir = app
        .path()
        .resource_dir()
        .ok()
        .map(|d| d.join("templates"));

    if let Some(ref ov) = override_dir {
        if ov.exists() {
            let counts = inspect_templates_dir(ov);
            if counts.total() > 0 {
                let diag = TemplatesDiagnostics {
                    active_dir: clean_display_path(ov),
                    source: "app_data_override".to_string(),
                    bundled_dir: bundled_dir.as_ref().map(|p| clean_display_path(p)),
                    override_dir: Some(clean_display_path(ov)),
                    total: counts.total(),
                    by_category: counts,
                    ready: true,
                };
                return (ov.clone(), diag);
            }
        }
    }

    if let Some(ref bundled) = bundled_dir {
        if bundled.exists() {
            let counts = inspect_templates_dir(bundled);
            let total = counts.total();
            let diag = TemplatesDiagnostics {
                active_dir: clean_display_path(bundled),
                source: "bundled_resource".to_string(),
                bundled_dir: Some(clean_display_path(bundled)),
                override_dir: override_dir.as_ref().map(|p| clean_display_path(p)),
                total,
                by_category: counts,
                ready: total > 0,
            };
            return (bundled.clone(), diag);
        }
    }

    let dev_candidates = [PathBuf::from("templates"), PathBuf::from("../templates")];
    let dev_dir = dev_candidates
        .iter()
        .find(|p| p.exists())
        .cloned()
        .unwrap_or_else(|| PathBuf::from("templates"));
    let counts = inspect_templates_dir(&dev_dir);
    let total = counts.total();

    let diag = TemplatesDiagnostics {
        active_dir: clean_display_path(&dev_dir),
        source: "dev_fallback".to_string(),
        bundled_dir: bundled_dir.as_ref().map(|p| clean_display_path(p)),
        override_dir: override_dir.as_ref().map(|p| clean_display_path(p)),
        total,
        by_category: counts,
        ready: total > 0,
    };
    (dev_dir, diag)
}

fn validate_config(cfg: &AppConfig) -> Result<(), String> {
    if !(1024..=65535).contains(&cfg.gsi_port) {
        return Err("Porta GSI inválida: use um valor entre 1024 e 65535.".to_string());
    }
    if !(10..=300).contains(&cfg.gsi_timeout_secs) {
        return Err("Timeout GSI inválido: use um valor entre 10 e 300 segundos.".to_string());
    }
    if cfg.gsi_token.trim().is_empty() {
        return Err("Token GSI não pode ser vazio.".to_string());
    }
    if cfg.hotkeys.toggle_mode.trim().is_empty()
        || cfg.hotkeys.toggle_visibility.trim().is_empty()
        || cfg.hotkeys.capture_vision.trim().is_empty()
    {
        return Err("Atalhos globais não podem ser vazios.".to_string());
    }
    Ok(())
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
fn set_compact_mode(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    compact: bool,
) -> Result<bool, String> {
    let win = app
        .get_webview_window("main")
        .ok_or_else(|| "Janela principal não encontrada".to_string())?;
    let anchor_side = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .anchor_side
        .clone();
    apply_compact_mode(&win, compact, &anchor_side)?;
    Ok(compact)
}

#[tauri::command]
fn get_gsi_snapshot(state: State<'_, SharedAppState>) -> GsiSnapshot {
    let mut guard = state.gsi_store.lock().unwrap_or_else(|e| e.into_inner());
    guard.current_snapshot(Instant::now())
}

#[tauri::command]
fn get_gsi_debug_payload(state: State<'_, SharedAppState>) -> Option<String> {
    let guard = state.gsi_store.lock().unwrap_or_else(|e| e.into_inner());
    guard.redacted_debug_json()
}

#[tauri::command]
fn get_templates_diagnostics(app: AppHandle) -> TemplatesDiagnostics {
    resolve_templates_with_diagnostics(&app).1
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
    validate_config(&next_config)?;

    let prev_config = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();

    let hotkeys_changed = prev_config.hotkeys.toggle_mode != next_config.hotkeys.toggle_mode
        || prev_config.hotkeys.toggle_visibility != next_config.hotkeys.toggle_visibility
        || prev_config.hotkeys.capture_vision != next_config.hotkeys.capture_vision;

    if hotkeys_changed {
        let _ = app.global_shortcut().unregister_all();
        if let Err(err) = register_global_hotkeys(&app, &next_config) {
            let _ = app.global_shortcut().unregister_all();
            let _ = register_global_hotkeys(&app, &prev_config);
            return Err(format!(
                "Falha ao aplicar novos atalhos (atalhos anteriores restaurados): {err}"
            ));
        }
    }

    save_config(&app, &next_config)?;

    {
        let mut gsi_guard = state.gsi_store.lock().unwrap_or_else(|e| e.into_inner());
        gsi_guard.update_policy(
            next_config.effective_gsi_token().to_string(),
            Duration::from_secs(next_config.gsi_timeout_secs),
        );
    }

    let anchor_changed = prev_config.anchor_side != next_config.anchor_side;
    {
        let mut guard = state.config.lock().unwrap_or_else(|e| e.into_inner());
        *guard = next_config.clone();
    }

    if anchor_changed {
        if let Some(win) = app.get_webview_window("main") {
            let _ = apply_window_anchor(&win, &next_config.anchor_side);
        }
    }
    Ok(next_config)
}

#[tauri::command]
fn preview_gsi_cfg(state: State<'_, SharedAppState>) -> String {
    let cfg = state
        .config
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    build_gsi_cfg_content(cfg.gsi_port, cfg.effective_gsi_token())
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
    let (port, token) = {
        let cfg = state.config.lock().unwrap_or_else(|e| e.into_inner());
        (cfg.gsi_port, cfg.effective_gsi_token().to_string())
    };
    let result = install_gsi_cfg(custom_path.as_deref(), port, &token);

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
async fn run_vision_scan(
    app: AppHandle,
    state: State<'_, SharedAppState>,
    custom_rois: Option<Vec<NormalizedRoi>>,
) -> Result<VisionScanResult, String> {
    let rois = custom_rois.unwrap_or_else(|| {
        state
            .rois
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    });
    let (templates_dir, diag) = resolve_templates_with_diagnostics(&app);
    let coordinator = Arc::clone(&state.vision_coordinator);
    let handle = app.clone();

    let result = tauri::async_runtime::spawn_blocking(move || {
        let Some(guard) = coordinator.try_begin_scan() else {
            return busy_scan_result(&diag.source);
        };
        let seq = guard.seq;
        let scan = run_on_demand_scan(&rois, &templates_dir, &diag.source, seq);
        if coordinator.mark_completed(seq) {
            let _ = handle.emit("vision:scan_completed", &scan);
        }
        scan
    })
    .await
    .map_err(|e| format!("Falha ao executar tarefa de captura: {e}"))?;

    Ok(result)
}

fn register_global_hotkeys(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let toggle_mode_key = config.hotkeys.toggle_mode.clone();
    let toggle_vis_key = config.hotkeys.toggle_visibility.clone();
    let vision_key = config.hotkeys.capture_vision.clone();

    app.global_shortcut()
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
        .map_err(|err| format!("Falha ao registrar atalho {toggle_mode_key}: {err}"))?;

    app.global_shortcut()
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
        .map_err(|err| format!("Falha ao registrar atalho {toggle_vis_key}: {err}"))?;

    app.global_shortcut()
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
                let coordinator = Arc::clone(&state.vision_coordinator);
                let (templates_dir, diag) = resolve_templates_with_diagnostics(&handle);

                tauri::async_runtime::spawn_blocking(move || {
                    let Some(guard) = coordinator.try_begin_scan() else {
                        info!("Captura F8 ignorada: outro scan já está em andamento.");
                        return;
                    };
                    let seq = guard.seq;
                    let result = run_on_demand_scan(&rois, &templates_dir, &diag.source, seq);
                    if coordinator.mark_completed(seq) {
                        let _ = handle.emit("vision:scan_completed", &result);
                    }
                });
            }
        })
        .map_err(|err| format!("Falha ao registrar atalho {vision_key}: {err}"))?;

    Ok(())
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
            let gsi_store = Arc::new(Mutex::new(GsiStore::new(
                config.effective_gsi_token().to_string(),
                Duration::from_secs(config.gsi_timeout_secs),
            )));
            let vision_coordinator = Arc::new(VisionCoordinator::new());

            app.manage(SharedAppState {
                window_state: Mutex::new(OverlayWindowState::default()),
                gsi_store: Arc::clone(&gsi_store),
                config: Mutex::new(config.clone()),
                rois: Mutex::new(load_rois(&handle)),
                vision_coordinator,
            });

            if let Some(win) = app.get_webview_window("main") {
                let _ = apply_window_anchor(&win, &config.anchor_side);
            }

            spawn_gsi_server(handle.clone(), gsi_port, gsi_store);
            if let Err(err) = register_global_hotkeys(&handle, &config) {
                warn!("{err}");
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_window_state,
            set_click_through,
            toggle_click_through,
            set_compact_mode,
            get_gsi_snapshot,
            get_gsi_debug_payload,
            get_templates_diagnostics,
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
