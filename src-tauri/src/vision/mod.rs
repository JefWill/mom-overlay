pub mod capture;
pub mod matcher;
pub mod ocr;
pub mod roi;

use capture::capture_dota2_window;
use chrono::Utc;
use matcher::{
    count_loaded_by_category, load_templates_from_dir, match_top_candidates, MatchCandidate,
    TemplateMatch, TemplatesCategoryCount,
};
use ocr::{run_windows_native_ocr, OcrParsedSignals};
use roi::NormalizedRoi;
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

/// Remove o prefixo de caminho estendido do Windows (`\\?\`) para exibição limpa na UI.
pub fn clean_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NormalizedBox {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl From<&NormalizedRoi> for NormalizedBox {
    fn from(roi: &NormalizedRoi) -> Self {
        Self {
            x: roi.x,
            y: roi.y,
            width: roi.width,
            height: roi.height,
        }
    }
}

/// Oferta/detecção estruturada v2.
/// Enquanto não houver segmentação individual por slot, `roi_bbox` representa a ROI inteira
/// analisada (`bbox_scope: "full_roi"`), e `slot_bbox` / `slot_index` permanecem `None`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedOffer {
    pub roi_id: String,
    pub roi_bbox: NormalizedBox,
    pub bbox_scope: String,
    pub slot_bbox: Option<NormalizedBox>,
    pub slot_index: Option<usize>,
    pub category: String,
    pub best_match_id: Option<String>,
    pub confidence: Option<f32>,
    pub needs_confirmation: bool,
    pub candidates: Vec<MatchCandidate>,
    pub price_gold: Option<u32>,
    pub rarity: Option<String>,
    pub sockets: Option<u32>,
    pub offer_state: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VisionScanResult {
    pub success: bool,
    pub scan_seq: u64,
    pub timestamp_iso: String,
    pub message: String,
    pub templates_loaded: usize,
    pub templates_by_category: TemplatesCategoryCount,
    pub templates_source: String,
    pub matches: Vec<TemplateMatch>,
    pub offers: Vec<DetectedOffer>,
    pub ocr_shop: Option<OcrParsedSignals>,
    pub ocr_eldritch: Option<OcrParsedSignals>,
}

/// Coordenador de concorrência para scans F8 e manuais.
/// Evita execuções paralelas sobrepostas e atribui sequência monotônica para descarte de resultados antigos.
pub struct VisionCoordinator {
    in_progress: AtomicBool,
    next_seq: AtomicU64,
    last_completed_seq: AtomicU64,
}

impl Default for VisionCoordinator {
    fn default() -> Self {
        Self::new()
    }
}

impl VisionCoordinator {
    pub fn new() -> Self {
        Self {
            in_progress: AtomicBool::new(false),
            next_seq: AtomicU64::new(1),
            last_completed_seq: AtomicU64::new(0),
        }
    }

    pub fn try_begin_scan(&self) -> Option<ScanGuard<'_>> {
        if self
            .in_progress
            .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
            .is_ok()
        {
            let seq = self.next_seq.fetch_add(1, Ordering::AcqRel);
            Some(ScanGuard {
                coordinator: self,
                seq,
            })
        } else {
            None
        }
    }

    pub fn should_accept_seq(&self, seq: u64) -> bool {
        let prev = self.last_completed_seq.load(Ordering::Acquire);
        seq > prev
    }

    pub fn mark_completed(&self, seq: u64) -> bool {
        loop {
            let prev = self.last_completed_seq.load(Ordering::Acquire);
            if seq <= prev {
                return false;
            }
            if self
                .last_completed_seq
                .compare_exchange(prev, seq, Ordering::AcqRel, Ordering::Acquire)
                .is_ok()
            {
                return true;
            }
        }
    }
}

pub struct ScanGuard<'a> {
    coordinator: &'a VisionCoordinator,
    pub seq: u64,
}

impl<'a> Drop for ScanGuard<'a> {
    fn drop(&mut self) {
        self.coordinator.in_progress.store(false, Ordering::Release);
    }
}

pub fn busy_scan_result(templates_source: &str) -> VisionScanResult {
    VisionScanResult {
        success: false,
        scan_seq: 0,
        timestamp_iso: Utc::now().to_rfc3339(),
        message: "Já existe uma captura F8 em andamento; aguarde a conclusão antes de disparar outra.".to_string(),
        templates_loaded: 0,
        templates_by_category: TemplatesCategoryCount::default(),
        templates_source: templates_source.to_string(),
        matches: Vec::new(),
        offers: Vec::new(),
        ocr_shop: None,
        ocr_eldritch: None,
    }
}

/// Pipeline sob demanda acionado exclusivamente via F8 ou botão no Modo Interativo.
pub fn run_on_demand_scan(
    rois: &[NormalizedRoi],
    templates_dir: &Path,
    templates_source: &str,
    scan_seq: u64,
) -> VisionScanResult {
    let timestamp_iso = Utc::now().to_rfc3339();
    let templates = load_templates_from_dir(templates_dir);
    let templates_by_category = count_loaded_by_category(&templates);
    let templates_loaded = templates_by_category.total();

    let frame = match capture_dota2_window() {
        Ok(img) => img,
        Err(err) => {
            return VisionScanResult {
                success: false,
                scan_seq,
                timestamp_iso,
                message: err,
                templates_loaded,
                templates_by_category,
                templates_source: templates_source.to_string(),
                matches: Vec::new(),
                offers: Vec::new(),
                ocr_shop: None,
                ocr_eldritch: None,
            };
        }
    };

    let mut matches = Vec::new();
    let mut offers = Vec::new();
    let mut ocr_shop = None;
    let mut ocr_eldritch = None;

    for r in rois {
        let Some(crop) = r.crop_from(&frame) else {
            continue;
        };

        if r.id == "souvenir_draft" {
            let candidates = match_top_candidates(&crop, &templates, "souvenirs", 3);
            if let Some(top) = candidates.first() {
                let needs_confirmation = top.confidence < 0.75;
                matches.push(TemplateMatch {
                    id: top.id.clone(),
                    category: top.category.clone(),
                    confidence: top.confidence,
                    needs_confirmation,
                });
                offers.push(DetectedOffer {
                    roi_id: r.id.clone(),
                    roi_bbox: NormalizedBox::from(r),
                    bbox_scope: "full_roi".to_string(),
                    slot_bbox: None,
                    slot_index: None,
                    category: "souvenirs".to_string(),
                    best_match_id: Some(top.id.clone()),
                    confidence: Some(top.confidence),
                    needs_confirmation,
                    candidates,
                    price_gold: None,
                    rarity: None,
                    sockets: None,
                    offer_state: None,
                });
            }
        } else if r.id == "shop_shelf" {
            let candidates = match_top_candidates(&crop, &templates, "antiques", 3);
            if let Ok(sig) = run_windows_native_ocr(&crop) {
                ocr_shop = Some(sig);
            }
            // Só associa preço/estado quando houver leitura OCR inequívoca; nunca inventa.
            let single_price = ocr_shop
                .as_ref()
                .filter(|s| s.detected_prices_gold.len() == 1)
                .map(|s| s.detected_prices_gold[0]);
            let offer_state = ocr_shop
                .as_ref()
                .and_then(|s| if s.sale_detected { Some("sale".to_string()) } else { None });

            if let Some(top) = candidates.first() {
                let needs_confirmation = top.confidence < 0.75;
                matches.push(TemplateMatch {
                    id: top.id.clone(),
                    category: top.category.clone(),
                    confidence: top.confidence,
                    needs_confirmation,
                });
                offers.push(DetectedOffer {
                    roi_id: r.id.clone(),
                    roi_bbox: NormalizedBox::from(r),
                    bbox_scope: "full_roi".to_string(),
                    slot_bbox: None,
                    slot_index: None,
                    category: "antiques".to_string(),
                    best_match_id: Some(top.id.clone()),
                    confidence: Some(top.confidence),
                    needs_confirmation,
                    candidates,
                    price_gold: single_price,
                    rarity: None,
                    sockets: None,
                    offer_state,
                });
            }
        } else if r.id == "eldritch_panel" {
            if let Ok(sig) = run_windows_native_ocr(&crop) {
                ocr_eldritch = Some(sig);
            }
        }
    }

    let message = if templates.is_empty() {
        format!(
            "Captura concluída (OCR executado). Zero templates de ícone em {} ({}) — adicione ícones PNG em templates/{{souvenirs,antiques,items}}/ para ativar reconhecimento visual.",
            clean_display_path(templates_dir),
            templates_source
        )
    } else {
        format!(
            "Captura F8 #{} concluída: {} oferta(s)/match(es) com {} template(s) (souvenirs: {}, antiques: {}, items: {}).",
            scan_seq,
            offers.len(),
            templates_loaded,
            templates_by_category.souvenirs,
            templates_by_category.antiques,
            templates_by_category.items
        )
    };

    VisionScanResult {
        success: true,
        scan_seq,
        timestamp_iso,
        message,
        templates_loaded,
        templates_by_category,
        templates_source: templates_source.to_string(),
        matches,
        offers,
        ocr_shop,
        ocr_eldritch,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coordinator_blocks_concurrent_scans_and_tracks_monotonic_seq() {
        let coord = VisionCoordinator::new();

        let g1 = coord.try_begin_scan().expect("primeiro scan deve iniciar");
        assert_eq!(g1.seq, 1);
        assert!(coord.try_begin_scan().is_none(), "scan concorrente deve ser bloqueado");
        drop(g1);

        assert!(coord.mark_completed(1));
        assert!(!coord.mark_completed(1), "sequência repetida deve ser descartada");
        assert!(!coord.should_accept_seq(1));

        let g2 = coord.try_begin_scan().expect("segundo scan após drop deve iniciar");
        assert_eq!(g2.seq, 2);
        assert!(coord.should_accept_seq(2));
        drop(g2);
        assert!(coord.mark_completed(2));
        assert!(!coord.mark_completed(1), "resultado antigo não pode sobrescrever mais novo");
    }

    #[test]
    fn detected_offer_keeps_unknown_fields_null() {
        let offer = DetectedOffer {
            roi_id: "shop_shelf".to_string(),
            roi_bbox: NormalizedBox {
                x: 0.1,
                y: 0.2,
                width: 0.3,
                height: 0.4,
            },
            bbox_scope: "full_roi".to_string(),
            slot_bbox: None,
            slot_index: None,
            category: "antiques".to_string(),
            best_match_id: Some("spell_prism".to_string()),
            confidence: Some(0.92),
            needs_confirmation: false,
            candidates: Vec::new(),
            price_gold: None,
            rarity: None,
            sockets: None,
            offer_state: None,
        };
        let json = serde_json::to_value(&offer).expect("serializar DetectedOffer");
        assert_eq!(json["bbox_scope"], "full_roi");
        assert!(json["slot_bbox"].is_null());
        assert!(json["slot_index"].is_null());
        assert!(json["price_gold"].is_null());
        assert!(json["rarity"].is_null());
        assert!(json["sockets"].is_null());
        assert!(json["offer_state"].is_null());
    }

    #[test]
    fn clean_display_path_strips_windows_extended_prefix() {
        let p = Path::new(r"\\?\D:\dota2overlay\templates");
        assert_eq!(clean_display_path(p), r"D:\dota2overlay\templates");
        let normal = Path::new(r"D:\dota2overlay\templates");
        assert_eq!(clean_display_path(normal), r"D:\dota2overlay\templates");
    }
}
