use image::DynamicImage;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct OcrParsedSignals {
    pub raw_text: String,
    pub detected_prices_gold: Vec<u32>,
    pub sale_detected: bool,
    pub eldritch_keywords: Vec<String>,
    pub confidence: f32,
}

/// Extrai sinais estruturados (preços em ouro, tags SALE e palavras-chave Eldritch)
/// a partir do texto retornado pelo OCR nativo do Windows.
pub fn parse_ocr_signals(raw_text: &str) -> OcrParsedSignals {
    let lower = raw_text.to_lowercase();
    let sale_detected = lower.contains("sale")
        || lower.contains("promo")
        || lower.contains("% off")
        || lower.contains("discount");

    let mut detected_prices_gold = Vec::new();
    for token in raw_text.split_whitespace() {
        let cleaned: String = token
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect();
        if let Ok(val) = cleaned.parse::<u32>() {
            if (200..=12000).contains(&val) {
                detected_prices_gold.push(val);
            }
        }
    }

    let known_eldritch = [
        "eldritch",
        "-damage",
        "-attack",
        "-spell",
        "-armor",
        "-move speed",
        "-max health",
        "+cooldown",
    ];
    let eldritch_keywords = known_eldritch
        .iter()
        .filter(|kw| lower.contains(**kw))
        .map(|kw| (*kw).to_string())
        .collect();

    OcrParsedSignals {
        raw_text: raw_text.to_string(),
        detected_prices_gold,
        sale_detected,
        eldritch_keywords,
        confidence: if raw_text.trim().is_empty() { 0.0 } else { 0.82 },
    }
}

/// Executa OCR nativo do Windows (Windows.Media.Ocr.OcrEngine) sobre uma ROI recortada.
/// Em sistemas não-Windows, retorna erro descritivo sem quebrar a compilação.
#[cfg(target_os = "windows")]
pub fn run_windows_native_ocr(img: &DynamicImage) -> Result<OcrParsedSignals, String> {
    use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
    use windows::Media::Ocr::OcrEngine;
    use windows::Security::Cryptography::CryptographicBuffer;

    let rgba = img.to_rgba8();
    let width = rgba.width() as i32;
    let height = rgba.height() as i32;
    let bytes = rgba.into_raw();

    let engine = OcrEngine::TryCreateFromUserProfileLanguages()
        .map_err(|e| format!("Windows OCR indisponível neste perfil de idioma: {e}"))?;

    let buffer = CryptographicBuffer::CreateFromByteArray(&bytes)
        .map_err(|e| format!("Falha ao alocar buffer OCR: {e}"))?;

    let bitmap = SoftwareBitmap::CreateCopyFromBuffer(
        &buffer,
        BitmapPixelFormat::Rgba8,
        width,
        height,
    )
    .map_err(|e| format!("Falha ao criar SoftwareBitmap para OCR: {e}"))?;

    let async_op = engine
        .RecognizeAsync(&bitmap)
        .map_err(|e| format!("Falha ao iniciar RecognizeAsync: {e}"))?;

    let result = async_op
        .get()
        .map_err(|e| format!("Erro durante execução do Windows OCR: {e}"))?;

    let text = result
        .Text()
        .map_err(|e| format!("Falha ao ler texto OCR: {e}"))?
        .to_string();

    Ok(parse_ocr_signals(&text))
}

#[cfg(not(target_os = "windows"))]
pub fn run_windows_native_ocr(_img: &DynamicImage) -> Result<OcrParsedSignals, String> {
    Err("Windows Native OCR disponível apenas em builds Windows.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_prices_sale_and_eldritch_keywords() {
        let text = "SALE 30% off — 1200g Relic, 50 noise, 15000 cap, 4500 gold. Eldritch: -damage +cooldown";
        let sig = parse_ocr_signals(text);

        assert!(sig.sale_detected);
        assert_eq!(sig.detected_prices_gold, vec![1200, 4500]);
        assert!(sig.eldritch_keywords.contains(&"eldritch".to_string()));
        assert!(sig.eldritch_keywords.contains(&"-damage".to_string()));
        assert!(sig.eldritch_keywords.contains(&"+cooldown".to_string()));
        assert!(sig.confidence > 0.5);
    }

    #[test]
    fn empty_ocr_text_has_zero_confidence() {
        let sig = parse_ocr_signals("   \n\t  ");
        assert!(!sig.sale_detected);
        assert!(sig.detected_prices_gold.is_empty());
        assert!(sig.eldritch_keywords.is_empty());
        assert!((sig.confidence - 0.0).abs() < f32::EPSILON);
    }
}
