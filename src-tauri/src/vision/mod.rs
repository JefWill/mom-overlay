pub mod capture;
pub mod matcher;
pub mod ocr;
pub mod roi;

use capture::capture_dota2_window;
use chrono::Utc;
use matcher::{load_templates_from_dir, match_best_template, TemplateMatch};
use ocr::{run_windows_native_ocr, OcrParsedSignals};
use roi::NormalizedRoi;
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisionScanResult {
    pub success: bool,
    pub timestamp_iso: String,
    pub message: String,
    pub templates_loaded: usize,
    pub matches: Vec<TemplateMatch>,
    pub ocr_shop: Option<OcrParsedSignals>,
    pub ocr_eldritch: Option<OcrParsedSignals>,
}

/// Pipeline sob demanda acionado exclusivamente via F8 ou botão no Modo Interativo.
pub fn run_on_demand_scan(rois: &[NormalizedRoi], templates_dir: &Path) -> VisionScanResult {
    let timestamp_iso = Utc::now().to_rfc3339();
    let templates = load_templates_from_dir(templates_dir);

    let frame = match capture_dota2_window() {
        Ok(img) => img,
        Err(err) => {
            return VisionScanResult {
                success: false,
                timestamp_iso,
                message: err,
                templates_loaded: templates.len(),
                matches: Vec::new(),
                ocr_shop: None,
                ocr_eldritch: None,
            };
        }
    };

    let mut matches = Vec::new();
    let mut ocr_shop = None;
    let mut ocr_eldritch = None;

    for r in rois {
        let Some(crop) = r.crop_from(&frame) else {
            continue;
        };

        if r.id == "souvenir_draft" {
            if let Some(m) = match_best_template(&crop, &templates, "souvenirs") {
                matches.push(m);
            }
        } else if r.id == "shop_shelf" {
            if let Some(m) = match_best_template(&crop, &templates, "antiques") {
                matches.push(m);
            }
            if let Ok(sig) = run_windows_native_ocr(&crop) {
                ocr_shop = Some(sig);
            }
        } else if r.id == "eldritch_panel" {
            if let Ok(sig) = run_windows_native_ocr(&crop) {
                ocr_eldritch = Some(sig);
            }
        }
    }

    let message = if templates.is_empty() {
        "Captura concluída (OCR executado). Nenhum template de ícone encontrado em templates/ — adicione ícones PNG para ativar o reconhecimento visual de Souvenirs e Antiguidades.".to_string()
    } else {
        format!(
            "Captura F8 concluída: {} detecção(ões) com {} template(s) carregado(s).",
            matches.len(),
            templates.len()
        )
    };

    VisionScanResult {
        success: true,
        timestamp_iso,
        message,
        templates_loaded: templates.len(),
        matches,
        ocr_shop,
        ocr_eldritch,
    }
}
