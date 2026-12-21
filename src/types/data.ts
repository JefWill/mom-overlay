export type HeroAttribute = "strength" | "agility" | "intelligence" | "universal";
export type AntiqueRole = "cdr" | "spell_amp" | "save" | "lifesteal" | "boss_dps" | "tank";
export type DamageProfile = "magic" | "physical" | "pure" | "support" | "unknown";
export type AugmentRarity = "common" | "uncommon" | "rare" | "legendary" | "eldritch";
export type EldritchSeverity = "acceptable" | "neutral" | "dangerous";
export type VerificationStatus =
  | "verified_primary_game"
  | "verified_from_image"
  | "verified_public_tracker"
  | "ocr_only"
  | "unverified"
  | "unknown";
export type ProvenanceConfidence = "high" | "medium" | "low" | "unknown";
export type PoolVerificationStatus = "verified" | "unverified";
export type SouvenirScope = "hero_exclusive" | "shared" | "unknown";

/**
 * Metadados mínimos de proveniência para rastreio de origem sem inventar valores.
 * Campos `null` ou ausentes significam informação ainda não verificada em fonte primária.
 */
export interface DataProvenance {
  source?: string | null;
  source_date?: string | null;
  patch?: string | null;
  event?: string | null;
  confidence?: ProvenanceConfidence | number | null;
  verification_status?: VerificationStatus;
  evidence?: string[];
  notes?: string | null;
}

/**
 * Catálogo determinístico de heróis (Schema v2).
 * Não contém win rate, delta, sample runs ou recomendações empíricas.
 */
export interface HeroRecord {
  id: string;
  name: string;
  aliases: string[];
  gsi_name: string | null;
  gsi_name_confidence: ProvenanceConfidence;
  attribute: HeroAttribute | null;
  starter: boolean | null;
  unlock_cogs: number | null;
  allowed_antiques: string[] | null;
  allowed_antiques_status: PoolVerificationStatus;
  allowed_antiques_count_observed: number | null;
  known_souvenir_ids: string[];
  provenance: DataProvenance;
}

export interface HeroesDatabase {
  schema_version: 2;
  patch: string;
  provenance: DataProvenance;
  heroes: HeroRecord[];
}

/**
 * Catálogo determinístico mínimo de souvenirs (Schema v2).
 * Não contém estatísticas empíricas.
 */
export interface SouvenirRecord {
  id: string;
  name: string;
  scope: SouvenirScope;
  observed_hero_ids: string[];
  provenance: DataProvenance;
}

export interface SouvenirsDatabase {
  schema_version: 2;
  patch: string;
  provenance: DataProvenance;
  souvenirs: SouvenirRecord[];
}

/**
 * Catálogo determinístico mínimo de itens normais (Schema v2).
 * `cost: null` quando não há fonte primária no pacote.
 */
export interface CatalogItemRecord {
  id: string;
  name: string;
  gsi_name: string | null;
  cost: number | null;
  has_active_cooldown: boolean | null;
  kind: "normal_item";
  provenance: DataProvenance;
}

export interface ItemsDatabase {
  schema_version: 2;
  patch: string;
  provenance: DataProvenance;
  items: CatalogItemRecord[];
}

export interface BaseItemRecord {
  id: string;
  name: string;
  gsi_name?: string | null;
  cost: number | null;
  provenance: DataProvenance;
}

export interface AntiqueRecord {
  id: string;
  name: string;
  gsi_name: string | null;
  is_intermediate: boolean;
  in_achievement_checklist: boolean | null;
  components: string[] | null;
  alt_recipes?: string[][] | null;
  recipe_cost: number | null;
  total_cost: number | null;
  augment_slots: number | null;
  roles: AntiqueRole[] | null;
  upgradable_to: string[] | null;
  legacy_notes?: string | null;
  provenance: DataProvenance;
}

export interface AntiquesDatabase {
  schema_version: 2;
  patch: string;
  legacy_snapshot_path: string;
  provenance: DataProvenance;
  base_items: Record<string, BaseItemRecord>;
  antiques: AntiqueRecord[];
}

export interface RouteAugmentNote {
  label: string;
  source_ability_or_souvenir: string | null;
  overall_win_rate_pct: number | null;
  harlequin_plus_win_rate_pct: number | null;
  picked_pct: number | null;
}

export interface RouteUnverifiedCoreSlot {
  slot: number;
  status: "unverified_icon";
  evidence: string;
  notes: string;
}

export interface RouteSouvenirPairNote {
  souvenir_ids: [string, string];
  overall_win_rate_pct: number | null;
  harlequin_plus_win_rate_pct: number | null;
  peak_damage_text: string | null;
  median_damage_text: string | null;
}

export interface RouteNpcHighlight {
  npc: string;
  option: string;
  action: "take" | "skip" | "even";
  delta_pp: number | null;
}

export interface RouteAllySynergy {
  hero_id: string;
  delta_pp: number;
}

export interface RouteEmpiricalMetrics {
  hero_total_runs_exact: number | null;
  hero_overall_win_rate_pct: number | null;
  hero_delta_since_dec10_pp: number | null;
  souvenir_runs_text: string | null;
  souvenir_runs_exact: number | null;
  souvenir_overall_win_rate_pct: number | null;
  souvenir_overall_delta_pp: number | null;
  souvenir_harlequin_plus_win_rate_pct: number | null;
  souvenir_harlequin_plus_delta_pp: number | null;
}

export interface SouvenirBuildRecord {
  souvenir_id: string;
  core_item_ids_verified: string[];
  unverified_core_item_slots: RouteUnverifiedCoreSlot[];
  augment_to_chase: string | null;
  souvenir_runs_text: string | null;
  overall_win_rate_pct: number | null;
  harlequin_plus_win_rate_pct: number | null;
  overall_delta_pp: number | null;
  harlequin_plus_delta_pp: number | null;
  provenance: DataProvenance;
}

/**
 * Camada empírica e de recomendação (Schema v2).
 * Separada dos catálogos determinísticos.
 */
export interface RouteRecord {
  id: string;
  hero_id: string;
  name: string;
  kind: "empirical_build";
  starting_souvenir_id: string;
  alternate_souvenir_ids: string[];
  damage_profile: DamageProfile;
  core_item_ids_verified: string[];
  unverified_core_item_slots: RouteUnverifiedCoreSlot[];
  augment_to_chase: string | null;
  chapter_buy_order?: {
    chapter_1: string[];
    chapter_2: string[];
    chapter_3: string[];
  } | null;
  priority_augments: RouteAugmentNote[];
  top_souvenir_pairs: RouteSouvenirPairNote[];
  npc_highlights: RouteNpcHighlight[];
  best_allies: RouteAllySynergy[];
  worst_allies: RouteAllySynergy[];
  boss_survival_items: string[];
  synergy_notes: string | null;
  souvenir_pivots: Record<string, string>;
  souvenir_builds?: SouvenirBuildRecord[];
  empirical: RouteEmpiricalMetrics;
  provenance: DataProvenance;
}

export interface RoutesDatabase {
  schema_version: 2;
  patch: string;
  provenance: DataProvenance;
  routes: RouteRecord[];
}

export interface ItemSupportAugment {
  id: string;
  name: string;
  category: "item_support";
  description: string;
  requires_active_cooldown: boolean;
  positioning_rule: string | null;
  provenance?: DataProvenance;
}

export interface SocketToolAugment {
  id: string;
  name: string;
  category: "socket_tools";
  description: string;
  provenance?: DataProvenance;
}

export interface EldritchModifierRecord {
  id: string;
  name: string;
  category: "eldritch";
  penalty_type: string;
  description: string;
  profile_severity: Record<Exclude<DamageProfile, "unknown">, EldritchSeverity>;
  provenance?: DataProvenance;
}

export interface AugmentsDatabase {
  patch: string;
  provenance?: DataProvenance;
  rarity_price_surcharge: Record<AugmentRarity, number>;
  item_support: ItemSupportAugment[];
  socket_tools: SocketToolAugment[];
  passive_or_no_cooldown_items: string[];
  eldritch_modifiers: EldritchModifierRecord[];
  categories: string[];
}

export interface StrangeExchangeNode {
  id: string;
  track_id: string;
  rank: number;
  name: string;
  cost: number;
  is_capstone: boolean;
  effect: string;
  provenance?: DataProvenance;
}

export interface StrangeExchangeTrack {
  id: string;
  name: string;
  description: string;
  total_cost: number;
  nodes: StrangeExchangeNode[];
  provenance?: DataProvenance;
}

export interface StrangeExchangeDatabase {
  patch: string;
  provenance?: DataProvenance;
  total_nodes: number;
  total_points: number;
  cogs_formula: {
    base: number;
    per_point_step: number;
    expression: string;
  };
  tracks: StrangeExchangeTrack[];
}
