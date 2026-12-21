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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MatchCandidate {
    pub id: String,
    pub category: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
pub struct TemplatesCategoryCount {
    pub souvenirs: usize,
    pub antiques: usize,
    pub items: usize,
}

impl TemplatesCategoryCount {
    pub fn total(&self) -> usize {
        self.souvenirs + self.antiques + self.items
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplatesDiagnostics {
    pub active_dir: String,
    pub source: String,
    pub bundled_dir: Option<String>,
    pub override_dir: Option<String>,
    pub total: usize,
    pub by_category: TemplatesCategoryCount,
    pub ready: bool,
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

fn is_supported_image(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    matches!(ext.to_lowercase().as_str(), "png" | "jpg" | "jpeg" | "webp")
}

/// Conta rapidamente arquivos de imagem suportados por categoria em `templates/`.
pub fn inspect_templates_dir(templates_root: &Path) -> TemplatesCategoryCount {
    let count_cat = |category: &str| -> usize {
        let dir = templates_root.join(category);
        let Ok(read_dir) = fs::read_dir(&dir) else {
            return 0;
        };
        read_dir
            .flatten()
            .filter(|entry| is_supported_image(&entry.path()))
            .count()
    };

    TemplatesCategoryCount {
        souvenirs: count_cat("souvenirs"),
        antiques: count_cat("antiques"),
        items: count_cat("items"),
    }
}

pub fn count_loaded_by_category(templates: &[TemplateEntry]) -> TemplatesCategoryCount {
    let mut counts = TemplatesCategoryCount::default();
    for entry in templates {
        match entry.category.as_str() {
            "souvenirs" => counts.souvenirs += 1,
            "antiques" => counts.antiques += 1,
            "items" => counts.items += 1,
            _ => {}
        }
    }
    counts
}

/// Carrega templates de ícones (.png/.jpg/.jpeg/.webp) de `templates/<category>/`.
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
            if !is_supported_image(&path) {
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

/// Retorna os melhores candidatos ordenados por confiança decrescente.
pub fn match_top_candidates(
    crop: &DynamicImage,
    templates: &[TemplateEntry],
    category: &str,
    limit: usize,
) -> Vec<MatchCandidate> {
    let query_hash = compute_dhash(crop);
    let mut scored: Vec<MatchCandidate> = templates
        .iter()
        .filter(|t| t.category == category)
        .map(|t| MatchCandidate {
            id: t.id.clone(),
            category: t.category.clone(),
            confidence: hash_similarity(query_hash, t.dhash),
        })
        .collect();

    scored.sort_by(|a, b| b.confidence.total_cmp(&a.confidence));
    scored.truncate(limit);
    scored
}

/// Compara um recorte de ROI contra os templates carregados da categoria informada.
pub fn match_best_template(
    crop: &DynamicImage,
    templates: &[TemplateEntry],
    category: &str,
) -> Option<TemplateMatch> {
    match_top_candidates(crop, templates, category, 1)
        .into_iter()
        .next()
        .map(|top| TemplateMatch {
            id: top.id,
            category: top.category,
            confidence: top.confidence,
            needs_confirmation: top.confidence < 0.75,
        })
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

        let top = match_top_candidates(&normal, &templates, "antiques", 3);
        assert_eq!(top.len(), 2);
        assert_eq!(top[0].id, "antique_match");
        assert_eq!(top[1].id, "antique_other");
    }

    #[test]
    fn counts_loaded_templates_by_category() {
        let entries = vec![
            TemplateEntry {
                id: "a".to_string(),
                category: "souvenirs".to_string(),
                dhash: 0,
            },
            TemplateEntry {
                id: "b".to_string(),
                category: "antiques".to_string(),
                dhash: 1,
            },
            TemplateEntry {
                id: "c".to_string(),
                category: "antiques".to_string(),
                dhash: 2,
            },
        ];
        let counts = count_loaded_by_category(&entries);
        assert_eq!(counts.souvenirs, 1);
        assert_eq!(counts.antiques, 2);
        assert_eq!(counts.items, 0);
        assert_eq!(counts.total(), 3);
    }
}
