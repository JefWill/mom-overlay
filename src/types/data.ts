export type HeroAttribute = "strength" | "agility" | "intelligence" | "universal";
export type AntiqueRole = "cdr" | "spell_amp" | "save" | "lifesteal" | "boss_dps" | "tank";
export type DamageProfile = "magic" | "physical" | "pure" | "support";
export type AugmentRarity = "common" | "uncommon" | "rare" | "legendary" | "eldritch";
export type EldritchSeverity = "acceptable" | "neutral" | "dangerous";

export interface HeroRecord {
  id: string;
  gsi_name: string;
  name: string;
  attribute: HeroAttribute;
  starter: boolean;
  unlock_cogs: number;
  allowed_antiques: string[];
  exclusive_souvenirs: string[];
  main_pool: string[];
  flex_pool: string[];
}

export interface HeroesDatabase {
  patch: string;
  heroes: HeroRecord[];
}

export interface BaseItemRecord {
  id: string;
  name: string;
  cost: number;
}

export interface AntiqueRecord {
  id: string;
  name: string;
  is_intermediate: boolean;
  components: string[];
  recipe_cost: number;
  total_cost: number;
  augment_slots: number;
  roles: AntiqueRole[];
  upgradable_to: string | null;
}

export interface AntiquesDatabase {
  patch: string;
  base_items: Record<string, BaseItemRecord>;
  antiques: AntiqueRecord[];
}

export interface RouteRecord {
  id: string;
  hero_id: string;
  name: string;
  starting_souvenir: string;
  alternate_souvenirs: string[];
  damage_profile: DamageProfile;
  chapter_buy_order: {
    chapter_1: string[];
    chapter_2: string[];
    chapter_3: string[];
  };
  priority_augments: string[];
  boss_survival_items: string[];
  synergy_notes: string;
  souvenir_pivots: Record<string, string>;
}

export interface RoutesDatabase {
  patch: string;
  routes: RouteRecord[];
}

export interface ItemSupportAugment {
  id: string;
  name: string;
  category: "item_support";
  description: string;
  requires_active_cooldown: boolean;
  positioning_rule: string | null;
}

export interface SocketToolAugment {
  id: string;
  name: string;
  category: "socket_tools";
  description: string;
}

export interface EldritchModifierRecord {
  id: string;
  name: string;
  category: "eldritch";
  penalty_type: string;
  description: string;
  profile_severity: Record<DamageProfile, EldritchSeverity>;
}

export interface AugmentsDatabase {
  patch: string;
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
}

export interface StrangeExchangeTrack {
  id: string;
  name: string;
  description: string;
  total_cost: number;
  nodes: StrangeExchangeNode[];
}

export interface StrangeExchangeDatabase {
  patch: string;
  total_nodes: number;
  total_points: number;
  cogs_formula: {
    base: number;
    per_point_step: number;
    expression: string;
  };
  tracks: StrangeExchangeTrack[];
}
