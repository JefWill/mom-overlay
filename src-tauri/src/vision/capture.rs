use image::DynamicImage;

/// Captura sob demanda (100% VAC-Safe, via Desktop Window Manager / xcap)
/// exclusivamente da janela do Dota 2, sem hooks gráficos ou leitura de memória.
pub fn capture_dota2_window() -> Result<DynamicImage, String> {
    let windows = xcap::Window::all()
        .map_err(|e| format!("Falha ao enumerar janelas do sistema: {e}"))?;

    let dota_win = windows
        .into_iter()
        .find(|w| {
            let title = w.title().to_lowercase();
            let app = w.app_name().to_lowercase();
            title.contains("dota 2") || app.contains("dota2")
        })
        .ok_or_else(|| {
            "Janela do Dota 2 não encontrada. Certifique-se de rodar o jogo em Modo Janela sem Bordas."
                .to_string()
        })?;

    if dota_win.is_minimized() {
        return Err("A janela do Dota 2 está minimizada; restaure-a antes de pressionar F8.".to_string());
    }

    let rgba = dota_win
        .capture_image()
        .map_err(|e| format!("Falha ao capturar imagem da janela do Dota 2: {e}"))?;

    Ok(DynamicImage::ImageRgba8(rgba))
}
