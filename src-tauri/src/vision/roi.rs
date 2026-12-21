use image::DynamicImage;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NormalizedRoi {
    pub id: String,
    pub label: String,
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl NormalizedRoi {
    /// Recorta a região de interesse usando coordenadas normalizadas (0.0 a 1.0),
    /// garantindo suporte automático a 1080p, 1440p e ultrawide.
    pub fn crop_from(&self, img: &DynamicImage) -> Option<DynamicImage> {
        let img_w = img.width();
        let img_h = img.height();
        if img_w == 0 || img_h == 0 {
            return None;
        }

        let x = (self.x.clamp(0.0, 1.0) * img_w as f32).round() as u32;
        let y = (self.y.clamp(0.0, 1.0) * img_h as f32).round() as u32;
        let w = (self.width.clamp(0.01, 1.0) * img_w as f32).round() as u32;
        let h = (self.height.clamp(0.01, 1.0) * img_h as f32).round() as u32;

        let safe_w = w.min(img_w.saturating_sub(x));
        let safe_h = h.min(img_h.saturating_sub(y));
        if safe_w < 4 || safe_h < 4 {
            return None;
        }

        Some(img.crop_imm(x, y, safe_w, safe_h))
    }
}

pub fn default_rois() -> Vec<NormalizedRoi> {
    vec![
        NormalizedRoi {
            id: "souvenir_draft".to_string(),
            label: "Draft de Souvenirs (3 cartas)".to_string(),
            x: 0.18,
            y: 0.22,
            width: 0.64,
            height: 0.44,
        },
        NormalizedRoi {
            id: "shop_shelf".to_string(),
            label: "Vitrine da Loja (Itens & Sales)".to_string(),
            x: 0.14,
            y: 0.18,
            width: 0.72,
            height: 0.56,
        },
        NormalizedRoi {
            id: "eldritch_panel".to_string(),
            label: "Modificadores Eldritch / Dificuldade".to_string(),
            x: 0.68,
            y: 0.08,
            width: 0.28,
            height: 0.26,
        },
    ]
}
