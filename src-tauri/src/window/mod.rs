use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OverlayWindowState {
    pub click_through: bool,
    pub visible: bool,
}

impl Default for OverlayWindowState {
    fn default() -> Self {
        Self {
            // Inicia em Modo Interativo para facilitar setup inicial; Alt+O alterna para Combate
            click_through: false,
            visible: true,
        }
    }
}

/// Alterna o modo click-through de forma 100% externa (VAC-Safe),
/// usando tanto a API nativa do Tauri quanto WS_EX_TRANSPARENT no Win32.
pub fn apply_click_through(window: &WebviewWindow, enabled: bool) -> Result<(), String> {
    window
        .set_ignore_cursor_events(enabled)
        .map_err(|e| format!("Falha ao aplicar set_ignore_cursor_events: {e}"))?;

    #[cfg(target_os = "windows")]
    {
        apply_win32_transparent_style(window, enabled)?;
    }

    Ok(())
}

#[cfg(target_os = "windows")]
fn apply_win32_transparent_style(window: &WebviewWindow, enabled: bool) -> Result<(), String> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_LAYERED, WS_EX_TRANSPARENT,
    };

    let hwnd_raw = window
        .hwnd()
        .map_err(|e| format!("Falha ao obter HWND da janela overlay: {e}"))?;
    let hwnd = HWND(hwnd_raw.0 as _);

    unsafe {
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let layered = WS_EX_LAYERED.0 as isize;
        let transparent = WS_EX_TRANSPARENT.0 as isize;

        let next_style = if enabled {
            ex_style | layered | transparent
        } else {
            (ex_style | layered) & !transparent
        };

        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next_style);
    }

    Ok(())
}

pub fn set_overlay_visibility(app: &AppHandle, visible: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Janela principal 'main' não encontrada".to_string())?;

    if visible {
        window
            .show()
            .map_err(|e| format!("Falha ao exibir janela: {e}"))?;
        let _ = window.set_always_on_top(true);
    } else {
        window
            .hide()
            .map_err(|e| format!("Falha ao ocultar janela: {e}"))?;
    }

    // Notifica o frontend para pausar/retomar animações e redesenhos quando oculto
    let _ = app.emit("overlay:visibility_changed", visible);
    Ok(())
}

/// Posiciona a janela overlay ancorada à margem esquerda ou direita do monitor ativo.
pub fn apply_window_anchor(window: &WebviewWindow, anchor_side: &str) -> Result<(), String> {
    let monitor = window
        .current_monitor()
        .map_err(|e| format!("Falha ao consultar monitor atual: {e}"))?
        .or_else(|| window.primary_monitor().ok().flatten())
        .ok_or_else(|| "Nenhum monitor disponível para ancoragem".to_string())?;

    let mon_pos = monitor.position();
    let mon_size = monitor.size();
    let win_size = window
        .outer_size()
        .map_err(|e| format!("Falha ao obter dimensões da janela: {e}"))?;

    let margin_x: i32 = 12;
    let preferred_margin_y: i32 = 42;
    let max_y = mon_pos.y + (mon_size.height as i32 - win_size.height as i32 - 8).max(0);
    let margin_y = if preferred_margin_y <= (mon_size.height as i32 - win_size.height as i32) {
        preferred_margin_y
    } else {
        8
    };

    let target_x = if anchor_side == "right" {
        mon_pos.x + mon_size.width as i32 - win_size.width as i32 - margin_x
    } else {
        mon_pos.x + margin_x
    };
    let target_y = (mon_pos.y + margin_y).clamp(mon_pos.y, max_y);

    window
        .set_position(tauri::PhysicalPosition::new(target_x, target_y))
        .map_err(|e| format!("Falha ao ancorar janela overlay: {e}"))
}

/// Alterna entre o modo compacto (faixa visual fixa de build/receita) e o modo completo
/// ajustando a altura automaticamente para caber com folga em 1366×768.
pub fn apply_compact_mode(
    window: &WebviewWindow,
    compact: bool,
    anchor_side: &str,
) -> Result<(), String> {
    let monitor_logical_height = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
        .map(|m| m.size().height as f64 / m.scale_factor())
        .unwrap_or(768.0);

    let size = if compact {
        tauri::LogicalSize::new(316.0, 176.0)
    } else {
        let clamped_height = 670.0_f64.min((monitor_logical_height - 56.0).max(480.0));
        tauri::LogicalSize::new(344.0, clamped_height)
    };

    window
        .set_size(size)
        .map_err(|e| format!("Falha ao redimensionar janela overlay: {e}"))?;
    apply_window_anchor(window, anchor_side)
}
