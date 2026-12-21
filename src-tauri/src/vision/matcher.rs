use image::{imageops::FilterType, DynamicImage};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateEntry {
    pub id: String,
    pub category: String,
    pub dhash: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateMatch {
    pub id: String,
    pub category: String,
    pub confidence: f32,
    pub needs_confirmation: bool,
}

/// Calcula perceptual difference hash (dHash 8×8 = 64 bits) imune ao idioma do cliente.
pub fn compute_dhash(img: &DynamicImage) -> u64 {
    let gray = img.resize_exact(9, 8, FilterType::Triangle).to_luma8();
    let mut hash: u64 = 0;
    let mut bit: u32 = 0;

    for y in 0..8 {
        for x in 0..8 {
            let left = gray.get_pixel(x, y)[0];
            let right = gray.get_pixel(x + 1, y)[0];
            if left > right {
                hash |= 1u64 << bit;
            }
            bit += 1;
        }
    }
    hash
}

pub fn hash_similarity(a: u64, b: u64) -> f32 {
    let dist = (a ^ b).count_ones() as f32;
    (1.0 - dist / 64.0).clamp(0.0, 1.0)
}

/// Carrega templates de ícones (.png/.jpg) de `templates/<category>/`.
pub fn load_templates_from_dir(templates_root: &Path) -> Vec<TemplateEntry> {
    let mut entries = Vec::new();
    let categories = ["souvenirs", "antiques", "items"];

    for category in categories {
        let dir = templates_root.join(category);
        let Ok(read_dir) = fs::read_dir(&dir) else {
            continue;
        };

        for entry in read_dir.flatten() {
            let path = entry.path();
            let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
                continue;
            };
            if !matches!(ext.to_lowercase().as_str(), "png" | "jpg" | "jpeg" | "webp") {
                continue;
            }
            let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
                continue;
            };
            if let Ok(img) = image::open(&path) {
                entries.push(TemplateEntry {
                    id: stem.to_string(),
                    category: category.to_string(),
                    dhash: compute_dhash(&img),
                });
            }
        }
    }

    entries
}

/// Compara um recorte de ROI contra os templates carregados da categoria informada.
pub fn match_best_template(
    crop: &DynamicImage,
    templates: &[TemplateEntry],
    category: &str,
) -> Option<TemplateMatch> {
    let query_hash = compute_dhash(crop);

    templates
        .iter()
        .filter(|t| t.category == category)
        .map(|t| {
            let confidence = hash_similarity(query_hash, t.dhash);
            TemplateMatch {
                id: t.id.clone(),
                category: t.category.clone(),
                confidence,
                needs_confirmation: confidence < 0.75,
            }
        })
        .max_by(|a, b| a.confidence.total_cmp(&b.confidence))
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageBuffer, Rgba};

    fn make_horizontal_gradient(invert: bool) -> DynamicImage {
        let img = ImageBuffer::from_fn(36, 32, |x, _y| {
            let v = ((x * 255) / 35) as u8;
            let lum = if invert { 255 - v } else { v };
            Rgba([lum, lum, lum, 255])
        });
        DynamicImage::ImageRgba8(img)
    }

    #[test]
    fn dhash_distinguishes_normal_and_inverted_gradients() {
        let normal = make_horizontal_gradient(false);
        let inverted = make_horizontal_gradient(true);

        let h_norm = compute_dhash(&normal);
        let h_norm_2 = compute_dhash(&normal);
        let h_inv = compute_dhash(&inverted);

        assert_eq!(h_norm, h_norm_2);
        assert!((hash_similarity(h_norm, h_norm_2) - 1.0).abs() < f32::EPSILON);
        assert!(hash_similarity(h_norm, h_inv) < 0.5);
    }

    #[test]
    fn match_best_template_filters_by_category() {
        let normal = make_horizontal_gradient(false);
        let inverted = make_horizontal_gradient(true);

        let templates = vec![
            TemplateEntry {
                id: "item_wrong_cat".to_string(),
                category: "items".to_string(),
                dhash: compute_dhash(&normal),
            },
            TemplateEntry {
                id: "antique_match".to_string(),
                category: "antiques".to_string(),
                dhash: compute_dhash(&normal),
            },
            TemplateEntry {
                id: "antique_other".to_string(),
                category: "antiques".to_string(),
                dhash: compute_dhash(&inverted),
            },
        ];

        let best = match_best_template(&normal, &templates, "antiques")
            .expect("deve encontrar melhor template");
        assert_eq!(best.id, "antique_match");
        assert_eq!(best.category, "antiques");
        assert!((best.confidence - 1.0).abs() < f32::EPSILON);
        assert!(!best.needs_confirmation);
    }
}
