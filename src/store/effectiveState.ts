import { getHeroByGsiName } from "@/engine";
import type { GsiSnapshot } from "@/types/gsi";

export type GsiStatus = "fresh" | "stale" | "offline";
export type ValueSource = "gsi" | "manual_override" | "manual_fallback";

export interface EffectiveStateInput {
  gsi: GsiSnapshot;
  manualHeroId: string;
  manualHeroOverride: string | null;
  manualGold: number;
  manualInventory: string[];
}

export interface EffectiveState {
  gsiStatus: GsiStatus;
  gsiFresh: boolean;
  detectedHeroId: string | null;
  effectiveHeroId: string;
  heroSource: ValueSource;
  effectiveGold: number;
  goldSource: Exclude<ValueSource, "manual_override">;
  effectiveInventory: string[];
  inventorySource: Exclude<ValueSource, "manual_override">;
}

/**
 * Separa claramente estado detectado (GSI), overrides manuais e estado efetivo usado pela UI/engine.
 * - Override manual de herói tem precedência sobre GSI até ser explicitamente limpo.
 * - Ouro e inventário só vêm da GSI quando ela está fresca (connected && !stale).
 */
export function selectEffectiveState(state: EffectiveStateInput): EffectiveState {
  const gsiFresh = state.gsi.connected && !state.gsi.stale;
  const gsiStatus: GsiStatus = gsiFresh
    ? "fresh"
    : state.gsi.stale
    ? "stale"
    : "offline";

  const detectedHero = gsiFresh ? getHeroByGsiName(state.gsi.hero_gsi_name) : undefined;
  const detectedHeroId = detectedHero?.id ?? null;

  let effectiveHeroId: string;
  let heroSource: ValueSource;
  if (state.manualHeroOverride) {
    effectiveHeroId = state.manualHeroOverride;
    heroSource = "manual_override";
  } else if (detectedHeroId) {
    effectiveHeroId = detectedHeroId;
    heroSource = "gsi";
  } else {
    effectiveHeroId = state.manualHeroId;
    heroSource = "manual_fallback";
  }

  return {
    gsiStatus,
    gsiFresh,
    detectedHeroId,
    effectiveHeroId,
    heroSource,
    effectiveGold: gsiFresh ? state.gsi.gold : state.manualGold,
    goldSource: gsiFresh ? "gsi" : "manual_fallback",
    effectiveInventory: gsiFresh ? state.gsi.inventory_items : state.manualInventory,
    inventorySource: gsiFresh ? "gsi" : "manual_fallback",
  };
}
