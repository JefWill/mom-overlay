import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  DEFAULT_APP_CONFIG,
  EMPTY_GSI_SNAPSHOT,
  type AppConfig,
  type GsiInstallResult,
  type GsiSnapshot,
  type OverlayWindowState,
} from "@/types/gsi";
import type { TemplatesDiagnostics, VisionScanResult } from "@/types/vision";
import { DEFAULT_ROIS, type RoiBox } from "@/store/useOverlayStore";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function fetchWindowState(): Promise<OverlayWindowState> {
  if (!isTauriRuntime()) {
    return { click_through: false, visible: true };
  }
  return invoke<OverlayWindowState>("get_window_state");
}

export async function toggleClickThrough(): Promise<OverlayWindowState> {
  if (!isTauriRuntime()) {
    return { click_through: false, visible: true };
  }
  return invoke<OverlayWindowState>("toggle_click_through");
}

export async function setOverlayCompactMode(compact: boolean): Promise<boolean> {
  if (!isTauriRuntime()) {
    return compact;
  }
  return invoke<boolean>("set_compact_mode", { compact });
}

export async function fetchGsiSnapshot(): Promise<GsiSnapshot> {
  if (!isTauriRuntime()) {
    return EMPTY_GSI_SNAPSHOT;
  }
  return invoke<GsiSnapshot>("get_gsi_snapshot");
}

export async function fetchGsiDebugPayload(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<string | null>("get_gsi_debug_payload");
}

export async function fetchTemplatesDiagnostics(): Promise<TemplatesDiagnostics> {
  if (!isTauriRuntime()) {
    return {
      active_dir: "templates",
      source: "browser_fallback",
      bundled_dir: null,
      override_dir: null,
      total: 0,
      by_category: { souvenirs: 0, antiques: 0, items: 0 },
      ready: false,
    };
  }
  return invoke<TemplatesDiagnostics>("get_templates_diagnostics");
}

export async function fetchAppConfig(): Promise<AppConfig> {
  if (!isTauriRuntime()) {
    return DEFAULT_APP_CONFIG;
  }
  return invoke<AppConfig>("get_app_config");
}

export async function persistAppConfig(nextConfig: AppConfig): Promise<AppConfig> {
  if (!isTauriRuntime()) {
    return nextConfig;
  }
  return invoke<AppConfig>("update_app_config", { nextConfig });
}

export async function autoDetectDotaPath(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  return invoke<string | null>("auto_detect_dota_path");
}

export async function installGsiCfg(customPath?: string): Promise<GsiInstallResult> {
  if (!isTauriRuntime()) {
    return {
      success: false,
      installed_path: null,
      cfg_content: "",
      launch_option: "-gamestateintegration",
      message: "Instalador automático disponível apenas no executável desktop Tauri (Windows).",
    };
  }
  return invoke<GsiInstallResult>("run_gsi_installer", {
    customPath: customPath && customPath.trim().length > 0 ? customPath.trim() : null,
  });
}

export async function fetchVisionRois(): Promise<RoiBox[]> {
  if (!isTauriRuntime()) {
    return DEFAULT_ROIS;
  }
  return invoke<RoiBox[]>("get_vision_rois");
}

export async function syncVisionRois(rois: RoiBox[]): Promise<RoiBox[]> {
  if (!isTauriRuntime()) {
    return rois;
  }
  return invoke<RoiBox[]>("update_vision_rois", { rois });
}

export async function triggerVisionScan(customRois?: RoiBox[]): Promise<VisionScanResult> {
  if (!isTauriRuntime()) {
    return {
      success: false,
      scan_seq: 0,
      timestamp_iso: new Date().toISOString(),
      message:
        "Captura F8 disponível apenas no executável desktop Windows com Dota 2 em Janela sem Bordas.",
      templates_loaded: 0,
      templates_by_category: { souvenirs: 0, antiques: 0, items: 0 },
      templates_source: "browser_fallback",
      matches: [],
      offers: [],
      ocr_shop: null,
      ocr_eldritch: null,
    };
  }
  return invoke<VisionScanResult>("run_vision_scan", {
    customRois: customRois ?? null,
  });
}

export async function subscribeOverlayEvents(handlers: {
  onGsiUpdate: (snapshot: GsiSnapshot) => void;
  onModeChanged: (state: OverlayWindowState) => void;
  onVisibilityChanged: (visible: boolean) => void;
  onVisionScanCompleted?: (result: VisionScanResult) => void;
}): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }

  const unlisteners = await Promise.all([
    listen<GsiSnapshot>("gsi:update", (e) => handlers.onGsiUpdate(e.payload)),
    listen<OverlayWindowState>("overlay:mode_changed", (e) =>
      handlers.onModeChanged(e.payload)
    ),
    listen<boolean>("overlay:visibility_changed", (e) =>
      handlers.onVisibilityChanged(e.payload)
    ),
    listen<VisionScanResult>("vision:scan_completed", (e) =>
      handlers.onVisionScanCompleted?.(e.payload)
    ),
  ]);

  return () => {
    for (const unlisten of unlisteners) {
      unlisten();
    }
  };
}
