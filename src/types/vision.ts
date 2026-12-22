export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateMatch {
  id: string;
  category: "souvenirs" | "antiques" | "items" | string;
  confidence: number;
  needs_confirmation: boolean;
}

export interface MatchCandidate {
  id: string;
  category: "souvenirs" | "antiques" | "items" | string;
  confidence: number;
}

export interface TemplatesCategoryCount {
  souvenirs: number;
  antiques: number;
  items: number;
}

export interface TemplatesDiagnostics {
  active_dir: string;
  source: "app_data_override" | "bundled_resource" | "dev_fallback" | string;
  bundled_dir: string | null;
  override_dir: string | null;
  total: number;
  by_category: TemplatesCategoryCount;
  ready: boolean;
}

export interface DetectedOffer {
  roi_id: string;
  /** Caixa normalizada da ROI inteira analisada (não é segmentação por slot enquanto `bbox_scope === "full_roi"`). */
  roi_bbox: NormalizedBox;
  bbox_scope: "full_roi" | "slot" | string;
  slot_bbox: NormalizedBox | null;
  slot_index: number | null;
  category: "souvenirs" | "antiques" | "items" | string;
  best_match_id: string | null;
  confidence: number | null;
  needs_confirmation: boolean;
  candidates: MatchCandidate[];
  price_gold: number | null;
  rarity: string | null;
  sockets: number | null;
  offer_state: string | null;
}

export interface OcrParsedSignals {
  raw_text: string;
  detected_prices_gold: number[];
  sale_detected: boolean;
  eldritch_keywords: string[];
  confidence: number;
}

export interface VisionScanResult {
  success: boolean;
  scan_seq: number;
  timestamp_iso: string;
  message: string;
  templates_loaded: number;
  templates_by_category: TemplatesCategoryCount;
  templates_source: string;
  matches: TemplateMatch[];
  offers: DetectedOffer[];
  ocr_shop: OcrParsedSignals | null;
  ocr_eldritch: OcrParsedSignals | null;
}
