export interface GsiSnapshot {
  connected: boolean;
  last_received_iso: string | null;
  hero_gsi_name: string | null;
  hero_level: number;
  alive: boolean;
  health: number;
  max_health: number;
  gold: number;
  clock_time: number;
  custom_game_name: string | null;
  inventory_items: string[];
  has_scepter: boolean;
  has_shard: boolean;
  raw_json: string | null;
}

export interface OverlayWindowState {
  click_through: boolean;
  visible: boolean;
}

export interface HotkeyConfig {
  toggle_mode: string;
  toggle_visibility: string;
  capture_vision: string;
}

export interface AppConfig {
  gsi_port: number;
  opacity: number;
  anchor_side: "left" | "right";
  dota_path: string | null;
  hotkeys: HotkeyConfig;
}

export interface GsiInstallResult {
  success: boolean;
  installed_path: string | null;
  cfg_content: string;
  launch_option: string;
  message: string;
}

export const EMPTY_GSI_SNAPSHOT: GsiSnapshot = {
  connected: false,
  last_received_iso: null,
  hero_gsi_name: null,
  hero_level: 0,
  alive: true,
  health: 0,
  max_health: 0,
  gold: 0,
  clock_time: 0,
  custom_game_name: null,
  inventory_items: [],
  has_scepter: false,
  has_shard: false,
  raw_json: null,
};

export const DEFAULT_APP_CONFIG: AppConfig = {
  gsi_port: 4099,
  opacity: 0.92,
  anchor_side: "left",
  dota_path: null,
  hotkeys: {
    toggle_mode: "Alt+O",
    toggle_visibility: "Alt+H",
    capture_vision: "F8",
  },
};
