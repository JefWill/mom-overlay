import type {
  AntiqueRecord,
  AugmentRarity,
  DamageProfile,
  EldritchSeverity,
} from "./data";

export interface DifficultyProfile {
  tier: number;
  name: string;
  extraLifeGold: number;
  goldRolloverPct: number;
  shrineFullReset: boolean;
  eldritchActive: boolean;
  encorePhaseTwo: boolean;
  doubleEldritchEnemies: boolean;
  secretAghanimPortal: boolean;
  enemyHpBonusPct: number;
  enemyDamageBonusPct: number;
  automatonMagicResistPct: number;
  finalBossMagicResistPct: number;
  rescueBoxHp: number;
  insanityWinsApplied: number;
}

export interface RecipeComponentNode {
  id: string;
  name: string;
  cost: number;
  isAntique: boolean;
  owned: boolean;
  children: RecipeComponentNode[];
}

export interface ExpandedRecipeResult {
  targetId: string;
  targetName: string;
  totalCost: number;
  remainingCost: number;
  baseComponents: Array<{
    id: string;
    name: string;
    cost: number;
    owned: boolean;
  }>;
  tree: RecipeComponentNode;
}

export interface StrangeExchangeOptions {
  allowHighFortuneForAugmentStack?: boolean;
  preferredStyle?: "balanced" | "magic" | "physical";
}

export interface StrangeExchangeAllocation {
  availablePoints: number;
  spentPoints: number;
  remainingPoints: number;
  selectedNodes: string[];
  trackRanks: Record<string, number>;
  fortuneCappedAt4: boolean;
  capstonesLocked: boolean;
  warnings: string[];
  nextMilestone: {
    targetPoints: number;
    pointsNeeded: number;
    cogsRequired: number;
    label: string;
  } | null;
}

export interface ShopOfferInput {
  itemId: string;
  name: string;
  basePrice: number;
  listedPrice?: number;
  onSale?: boolean;
  preSocketedRarities?: AugmentRarity[];
}

export interface ShopRecommendation {
  itemId: string;
  name: string;
  allowedForHero: boolean | null;
  verdict: "must_buy" | "good_buy" | "component_bait" | "skip_warn_50" | "unknown_pool" | "avoid";
  score: number;
  inflatedByGold: number;
  effectivePrice: number;
  affordable: boolean | null;
  breaksExtraLifeReserve: boolean | null;
  buyNowAllowed: boolean | null;
  holdReason: string | null;
  reasons: string[];
  skipPenaltyWarning: string | null;
}

export interface ScoredAntique {
  antique: AntiqueRecord;
  slotsPer1000Gold: number | null;
  matchesRoute: boolean;
}

export interface EldritchEvaluation {
  modifierId: string;
  name: string;
  damageProfile: DamageProfile;
  severity: EldritchSeverity;
  recommendation: string;
  cleanserHint: string;
}

export interface AugmentValidationResult {
  valid: boolean;
  warning: string | null;
  positioningTip: string | null;
}

export interface BossTacticalBrief {
  tier: number;
  tierName: string;
  rescueBoxHp: number;
  magicVsPhysicalNote: string;
  wheelMechanics: string[];
  encoreWarning: string | null;
  aghanimPortalNote: string | null;
  extraLifeReserveGold: number;
}
