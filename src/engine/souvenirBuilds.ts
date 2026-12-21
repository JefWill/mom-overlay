import type {
  RouteRecord,
  RouteUnverifiedCoreSlot,
  SouvenirBuildRecord,
} from "@/types/data";
import { getRoutesForHero } from "./eldritchAndBoss";

export interface ResolvedSouvenirBuild {
  route: RouteRecord | null;
  build: SouvenirBuildRecord | null;
  isSouvenirSpecific: boolean;
  coreItemIds: string[];
  unverifiedCoreItemSlots: RouteUnverifiedCoreSlot[];
  augmentToChase: string | null;
  overallWinRatePct: number | null;
  harlequinPlusWinRatePct: number | null;
  souvenirRunsText: string | null;
}

/**
 * Resolve a build ativa para um herói considerando o starting souvenir selecionado.
 * Se existir uma entrada em `route.souvenir_builds` para `souvenirId`, retorna os
 * core items, augment alvo e métricas específicas; caso contrário, faz fallback
 * gracioso para a build padrão da rota.
 */
export function getBuildForSouvenir(
  heroId: string,
  souvenirId: string | null | undefined
): ResolvedSouvenirBuild {
  const route = getRoutesForHero(heroId)[0] ?? null;

  if (!route) {
    return {
      route: null,
      build: null,
      isSouvenirSpecific: false,
      coreItemIds: [],
      unverifiedCoreItemSlots: [],
      augmentToChase: null,
      overallWinRatePct: null,
      harlequinPlusWinRatePct: null,
      souvenirRunsText: null,
    };
  }

  const normalizedSouvenir = souvenirId?.trim() || null;
  const matchedBuild = normalizedSouvenir
    ? route.souvenir_builds?.find((b) => b.souvenir_id === normalizedSouvenir) ?? null
    : null;

  if (matchedBuild) {
    return {
      route,
      build: matchedBuild,
      isSouvenirSpecific: true,
      coreItemIds: matchedBuild.core_item_ids_verified,
      unverifiedCoreItemSlots: matchedBuild.unverified_core_item_slots,
      augmentToChase: matchedBuild.augment_to_chase,
      overallWinRatePct: matchedBuild.overall_win_rate_pct,
      harlequinPlusWinRatePct: matchedBuild.harlequin_plus_win_rate_pct,
      souvenirRunsText: matchedBuild.souvenir_runs_text,
    };
  }

  return {
    route,
    build: null,
    isSouvenirSpecific: false,
    coreItemIds: route.core_item_ids_verified,
    unverifiedCoreItemSlots: route.unverified_core_item_slots,
    augmentToChase: route.augment_to_chase,
    overallWinRatePct: route.empirical.souvenir_overall_win_rate_pct,
    harlequinPlusWinRatePct: route.empirical.souvenir_harlequin_plus_win_rate_pct,
    souvenirRunsText: route.empirical.souvenir_runs_text,
  };
}
