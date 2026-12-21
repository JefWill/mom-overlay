export interface TemplateMatch {
  id: string;
  category: "souvenirs" | "antiques" | "items" | string;
  confidence: number;
  needs_confirmation: boolean;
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
  timestamp_iso: string;
  message: string;
  templates_loaded: number;
  matches: TemplateMatch[];
  ocr_shop: OcrParsedSignals | null;
  ocr_eldritch: OcrParsedSignals | null;
}
