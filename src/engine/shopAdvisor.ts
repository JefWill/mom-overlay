import heroesDbRaw from "@data/heroes.json";
import augmentsDbRaw from "@data/augments.json";
import type {
  AntiqueRecord,
  AugmentRarity,
  AugmentsDatabase,
  HeroRecord,
  HeroesDatabase,
  RouteRecord,
} from "@/types/data";
import type { ScoredAntique, ShopOfferInput, ShopRecommendation } from "@/types/engine";
import {
  getAllAntiques,
  getAllComponentIdsForAntique,
  getAntiqueById,
  normalizeItemId,
} from "./recipes";
import { getRerollBasePrice } from "./reroll";

const heroesDb = heroesDbRaw as HeroesDatabase;
const augmentsDb = augmentsDbRaw as AugmentsDatabase;

export function getAllHeroes(): HeroRecord[] {
  return heroesDb.heroes;
}

export function getHeroById(heroId: string): HeroRecord | undefined {
  return heroesDb.heroes.find((h) => h.id === heroId);
}

export function getHeroByGsiName(gsiName: string | null): HeroRecord | undefined {
  if (!gsiName) return undefined;
  const target = gsiName.trim().toLowerCase();
  return heroesDb.heroes.find(
    (h) => h.gsi_name !== null && h.gsi_name.toLowerCase() === target
  );
}

export function isHeroAntiquePoolVerified(hero?: HeroRecord | null): boolean {
  return (
    Boolean(hero) &&
    hero!.allowed_antiques_status === "verified" &&
    Array.isArray(hero!.allowed_antiques)
  );
}

function collectRouteTargetIds(route?: RouteRecord | null): string[] {
  if (!route) return [];
  const ids = [...route.core_item_ids_verified];
  if (route.chapter_buy_order) {
    ids.push(
      ...route.chapter_buy_order.chapter_1,
      ...route.chapter_buy_order.chapter_2,
      ...route.chapter_buy_order.chapter_3
    );
  }
  return ids.map(normalizeItemId);
}

/**
 * Filtro obrigatório de pool: retorna APENAS Antiguidades permitidas para o herói
 * quando o pool já está verificado. Se `allowed_antiques_status !== "verified"`,
 * retorna lista vazia sem confundir com "nenhuma antiguidade permitida".
 */
export function getAllowedAntiquesRanked(
  heroId: string,
  route?: RouteRecord | null
): ScoredAntique[] {
  const hero = getHeroById(heroId);
  if (!hero || !isHeroAntiquePoolVerified(hero)) return [];

  const allowedSet = new Set(hero.allowed_antiques!);
  const routeItems = new Set<string>(collectRouteTargetIds(route));

  return getAllAntiques()
    .filter((a) => !a.is_intermediate && allowedSet.has(a.id))
    .map((antique) => ({
      antique,
      slotsPer1000Gold:
        antique.augment_slots != null && antique.total_cost != null
          ? Number(((antique.augment_slots / Math.max(1, antique.total_cost)) * 1000).toFixed(2))
          : null,
      matchesRoute: routeItems.has(antique.id),
    }))
    .sort((a, b) => {
      if (a.matchesRoute !== b.matchesRoute) return a.matchesRoute ? -1 : 1;
      if (a.slotsPer1000Gold != null && b.slotsPer1000Gold != null && b.slotsPer1000Gold !== a.slotsPer1000Gold) {
        return b.slotsPer1000Gold - a.slotsPer1000Gold;
      }
      if (a.slotsPer1000Gold != null && b.slotsPer1000Gold == null) return -1;
      if (a.slotsPer1000Gold == null && b.slotsPer1000Gold != null) return 1;
      const costA = a.antique.total_cost ?? Number.MAX_SAFE_INTEGER;
      const costB = b.antique.total_cost ?? Number.MAX_SAFE_INTEGER;
      if (costA !== costB) return costA - costB;
      return a.antique.name.localeCompare(b.antique.name);
    });
}

/**
 * Calcula inflação de preço causada por Augments pré-encaixados na vitrine da loja:
 * Comum +250g, Incomum +500g, Raro +800g, Lendário +1.200g, Eldritch +0g.
 */
export function calculateAugmentPriceInflation(
  rarities: AugmentRarity[] = []
): number {
  return rarities.reduce(
    (sum, rarity) => sum + (augmentsDb.rarity_price_surcharge[rarity] ?? 0),
    0
  );
}

/**
 * Disciplina de reroll por capítulo:
 * - [regra] preço-base: 50g no Ato 1, +75g por ato seguinte (escala com o uso; incremento desconhecido).
 * - [empírico] vídeo 18/12/2026: rerollar cedo encarece rerolls tardios e compete com reserva de vida (≥500g em tiers altos).
 * - [recomendação] evitar nos Capítulos 1–2; janela de pesca = Capítulo 3 antes do boss, preservando reserva de Vida Extra.
 */
export function getRerollAdvice(chapter: 1 | 2 | 3, currentGold: number, extraLifeGold: number): {
  allowReroll: boolean;
  message: string;
  estimatedBasePrice: number | null;
  layerNote: string;
} {
  const estimatedBasePrice = getRerollBasePrice(chapter);
  const priceTag =
    estimatedBasePrice != null
      ? `base ${estimatedBasePrice}g (+uso desconhecido)`
      : "base indisponível";
  const layerNote = `[regra] ${priceTag} • [empírico] vídeo 18/12/2026 (patch 09/12/2026)`;

  if (chapter <= 2) {
    return {
      allowReroll: false,
      estimatedBasePrice,
      layerNote,
      message: `[recomendação] Capítulo ${chapter} (${priceTag}): evite dar reroll na loja; guarde ouro para a reserva de Vida Extra (${extraLifeGold}g; ≥500g nos tiers altos), promoções e a janela de pesca no Capítulo 3 antes do boss.`,
    };
  }
  if (currentGold < extraLifeGold) {
    return {
      allowReroll: false,
      estimatedBasePrice,
      layerNote,
      message: `[recomendação] Capítulo 3 (${priceTag}): segure rerolls até garantir a reserva de Vida Extra (${extraLifeGold}g).`,
    };
  }
  return {
    allowReroll: true,
    estimatedBasePrice,
    layerNote,
    message: `[recomendação] Capítulo 3 antes do boss (${priceTag}) com reserva de Vida Extra segura: janela ideal para pescar Antiguidades finais ou peças-chave.`,
  };
}

/**
 * Avalia uma oferta da loja aplicando todas as regras de RNG do Midway of Madness:
 * 1. Filtro estrito de hero.allowed_antiques
 * 2. Destaque de componentes base que aumentam a chance de rolar a Antiguidade alvo
 * 3. Aviso de penalidade -50% ao ignorar item-chave sem possuir componente dele
 * 4. Priorização de promoções (sale) e alerta de inflação por Augments pré-encaixados
 */
export function evaluateShopOffer(params: {
  offer: ShopOfferInput;
  heroId: string;
  route?: RouteRecord | null;
  ownedInventoryItems?: string[];
  skippedItemIds?: string[];
  currentGold?: number | null;
  chapter?: 1 | 2 | 3 | null;
  extraLifeReserveGold?: number | null;
}): ShopRecommendation {
  const { offer, heroId, route } = params;
  const hero = getHeroById(heroId);
  const itemId = normalizeItemId(offer.itemId);
  const antique: AntiqueRecord | undefined = getAntiqueById(itemId);
  const ownedSet = new Set((params.ownedInventoryItems ?? []).map(normalizeItemId));
  const skippedSet = new Set((params.skippedItemIds ?? []).map(normalizeItemId));

  const reasons: string[] = [];
  let score = 0;

  const inflatedByGold = calculateAugmentPriceInflation(offer.preSocketedRarities);
  const effectivePrice = offer.listedPrice ?? offer.basePrice + inflatedByGold;

  // 1. Filtro estrito de pool para Antiguidades finais (somente quando pool está verificado)
  let allowedForHero: boolean | null = true;
  if (antique && !antique.is_intermediate && hero) {
    if (!isHeroAntiquePoolVerified(hero)) {
      allowedForHero = null;
      reasons.push(
        `Pool de Antiguidades de ${hero.name} não verificado — não é possível confirmar permissão nesta versão.`
      );
    } else if (!hero.allowed_antiques!.includes(antique.id)) {
      return {
        itemId,
        name: offer.name,
        allowedForHero: false,
        verdict: "avoid",
        score: -100,
        inflatedByGold: 0,
        effectivePrice,
        affordable: params.currentGold != null ? params.currentGold >= effectivePrice : null,
        breaksExtraLifeReserve: null,
        buyNowAllowed: false,
        holdReason: "Fora do pool permitido do herói.",
        reasons: [
          `Fora do pool permitido de ${hero.name} (allowed_antiques). Nunca recomendar.`,
        ],
        skipPenaltyWarning: null,
      };
    }
  }

  const routeTargetIds = new Set<string>(collectRouteTargetIds(route));

  const isRouteTarget = routeTargetIds.has(itemId);
  if (isRouteTarget) {
    score += 50;
    reasons.push("Item prioritário da rota ativa.");
  }

  if (route && route.chapter_buy_order && params.chapter != null && isRouteTarget) {
    const inCurrentOrEarlier =
      (params.chapter >= 1 && route.chapter_buy_order.chapter_1.map(normalizeItemId).includes(itemId)) ||
      (params.chapter >= 2 && route.chapter_buy_order.chapter_2.map(normalizeItemId).includes(itemId)) ||
      (params.chapter >= 3 && route.chapter_buy_order.chapter_3.map(normalizeItemId).includes(itemId));
    if (!inCurrentOrEarlier) {
      reasons.push(`Item previsto para capítulo posterior ao Capítulo ${params.chapter}.`);
    }
  }

  // 2. Regra de Componentes: verifica se o item é componente de alguma Antiguidade alvo da rota
  const feedsTargetAntiques: string[] = [];
  for (const targetId of routeTargetIds) {
    const compSet = getAllComponentIdsForAntique(targetId);
    if (compSet.has(itemId)) {
      const targetAntique = getAntiqueById(targetId);
      if (targetAntique) feedsTargetAntiques.push(targetAntique.name);
    }
  }
  if (feedsTargetAntiques.length > 0 && !isRouteTarget) {
    score += 35;
    reasons.push(
      `Componente de ${feedsTargetAntiques.join(", ")} — comprá-lo aumenta a chance de a loja rolar a Antiguidade alvo.`
    );
  }

  // 3. Densidade de sockets (apenas quando augment_slots e total_cost são conhecidos)
  if (antique && antique.augment_slots != null && antique.augment_slots >= 6) {
    score += 20;
    reasons.push(
      `Alta densidade de sockets (${antique.augment_slots} slots${
        antique.total_cost != null
          ? ` • ${((antique.augment_slots / Math.max(1, antique.total_cost)) * 1000).toFixed(2)} slots/1k ouro`
          : ""
      }).`
    );
  }

  // 4. Promoções (sale) e inflação por Augments pré-encaixados
  if (offer.onSale) {
    score += 20;
    reasons.push("Em promoção (SALE) — prioridade econômica alta.");
  }

  if (inflatedByGold > 0) {
    score -= inflatedByGold >= 800 ? 15 : 8;
    reasons.push(
      `Preço inflacionado em +${inflatedByGold}g por Augment(s) pré-encaixado(s). Verifique se o Augment serve na sua rota.`
    );
  }

  // 5. Penalidade -50% ao ignorar item-chave sem ter componente dele
  let skipPenaltyWarning: string | null = null;
  if (isRouteTarget && !ownedSet.has(itemId)) {
    const componentsOfThisItem = getAllComponentIdsForAntique(itemId);
    const ownsAnyComponent = Array.from(componentsOfThisItem).some((c) =>
      ownedSet.has(c)
    );
    if (!ownsAnyComponent) {
      skipPenaltyWarning =
        "ALERTA -50% RNG: passar este item-chave sem possuir um componente dele reduz em 50% a chance de reaparecer na loja pelo resto da partida.";
    }
  }

  if (skippedSet.has(itemId)) {
    reasons.push("Marcado anteriormente como ignorado (-50% chance de reaparecer).");
  }

  // 6. Restrições de acessibilidade e reserva de Vida Extra (sem recalibrar scores por chute)
  const affordable =
    params.currentGold != null ? params.currentGold >= effectivePrice : null;
  const breaksExtraLifeReserve =
    params.currentGold != null && params.extraLifeReserveGold != null && affordable
      ? params.currentGold - effectivePrice < params.extraLifeReserveGold
      : null;

  let verdict: ShopRecommendation["verdict"] =
    allowedForHero === null ? "unknown_pool" : "avoid";
  if (isRouteTarget && score >= 45) {
    verdict = "must_buy";
  } else if (feedsTargetAntiques.length > 0) {
    verdict = "component_bait";
  } else if (score >= 20) {
    verdict = "good_buy";
  } else if (skipPenaltyWarning) {
    verdict = "skip_warn_50";
  }

  let buyNowAllowed: boolean | null =
    params.currentGold != null ? true : null;
  let holdReason: string | null = null;

  if (affordable === false && params.currentGold != null) {
    const deficit = effectivePrice - params.currentGold;
    buyNowAllowed = false;
    holdReason = `Não comprar agora: inacessível (faltam ${deficit}g — ${params.currentGold}g / ${effectivePrice}g).`;
    reasons.push(holdReason);
    if (verdict === "must_buy") {
      verdict = "good_buy";
    }
  } else if (
    breaksExtraLifeReserve === true &&
    params.currentGold != null &&
    params.extraLifeReserveGold != null
  ) {
    const leftover = params.currentGold - effectivePrice;
    buyNowAllowed = false;
    holdReason = `Não comprar agora: compra quebraria a reserva de Vida Extra (sobrariam ${leftover}g < mínimo ${params.extraLifeReserveGold}g).`;
    reasons.push(holdReason);
    if (verdict === "must_buy") {
      verdict = "good_buy";
    }
  }

  return {
    itemId,
    name: offer.name,
    allowedForHero,
    verdict,
    score,
    inflatedByGold,
    effectivePrice,
    affordable,
    breaksExtraLifeReserve,
    buyNowAllowed,
    holdReason,
    reasons,
    skipPenaltyWarning,
  };
}
