/**
 * CAMADAS (sempre separadas — código, dados e UI):
 *  - L1 "regra":        regra determinística do jogo (fórmula de preço-base por ato;
 *                       incremento por uso existe, mas o valor exato é desconhecido => null).
 *  - L2 "empírico":     estatística do vídeo thewondercow (18/12/2026), patch 09/12/2026
 *                       (regressão/dados do autor; não recalculada aqui).
 *  - L3 "recomendação": política de reroll/pin derivada de L1 + L2.
 */
export type RerollMechanicLayer = "regra" | "empírico" | "recomendação";

export const REROLL_EMPIRICAL_SOURCE = {
  layer: "empírico" as const,
  channel: "thewondercow",
  videoDate: "2026-12-18",
  patch: "2026-12-09",
  progressiveLegendaryStepPp: 0.2,
  pinSlotRemovalFraction: 1 / 3,
  earlyExtraLifeReserveMinGoldHighTier: 500,
} as const;

/** [L1 regra] Preço-base do reroll no Ato 1 (ouro). */
export const REROLL_BASE_PRICE_ACT_1 = 50;

/** [L1 regra] Acréscimo por ato seguinte ao Ato 1 (ouro). */
export const REROLL_BASE_PRICE_STEP_PER_ACT = 75;

/**
 * [L1 regra] Incremento de preço por uso consecutivo de reroll.
 * O jogo escala o custo com o uso, porém o incremento exato não é conhecido => `null`.
 */
export const REROLL_USAGE_INCREMENT_GOLD: null = null;

/**
 * [L1 regra] Retorna o preço-base do reroll para o ato/capítulo informado (antes do
 * escalonamento por uso, cujo incremento exato é desconhecido).
 *
 * - Ato 1: 50g
 * - Ato 2: 125g
 * - Ato 3: 200g
 * Retorna `null` se `act` não for um inteiro >= 1.
 */
export function getRerollBasePrice(act: number): number | null {
  if (!Number.isFinite(act) || act < 1) return null;
  const normalizedAct = Math.floor(act);
  return (
    REROLL_BASE_PRICE_ACT_1 +
    (normalizedAct - 1) * REROLL_BASE_PRICE_STEP_PER_ACT
  );
}

export interface PinAdviceInput {
  /** Desconto pesado na oferta (ex.: promoção forte em item-chave). */
  heavyDiscount?: boolean;
  /** Augment de raridade alta realmente necessário para a build. */
  highRarityNeeded?: boolean;
  /** Jogador já tem ouro suficiente para comprar agora. */
  canAffordNow?: boolean;
}

export interface PinAdvice {
  shouldPin: boolean;
  exceptionReason: "heavy_discount" | "high_rarity_unaffordable" | null;
  /** Fração aproximada de slots removidos da rolagem progressiva de lendários (L2). */
  legendarySlotLossFraction: number;
  /** Ganho progressivo por augment não-lendário visto, em pontos percentuais (L2). */
  progressiveLegendaryStepPp: number;
  layer: RerollMechanicLayer;
  evidenceLayer: "empírico";
  reason: string;
}

/**
 * [L2 empírico → L3 recomendação] Avalia se vale a pena dar *pin* em uma oferta da loja.
 *
 * Pinar remove ~1/3 dos slots que alimentam o contador progressivo de lendários
 * (+0,2 p.p. por augment não-lendário visto, resetando ao sair lendário).
 * Exceções aceitas pelo vídeo: desconto pesado OU augment de raridade alta que você
 * precisa e ainda não pode pagar.
 */
export function getPinAdvice(input: PinAdviceInput = {}): PinAdvice {
  const heavyDiscount = Boolean(input.heavyDiscount);
  const highRarityNeeded = Boolean(input.highRarityNeeded);
  const canAffordNow = Boolean(input.canAffordNow);

  if (heavyDiscount) {
    return {
      shouldPin: true,
      exceptionReason: "heavy_discount",
      legendarySlotLossFraction: REROLL_EMPIRICAL_SOURCE.pinSlotRemovalFraction,
      progressiveLegendaryStepPp:
        REROLL_EMPIRICAL_SOURCE.progressiveLegendaryStepPp,
      layer: "recomendação",
      evidenceLayer: "empírico",
      reason:
        "[recomendação] Exceção válida para pin: desconto pesado. [empírico] Pinar ainda remove ~1/3 dos slots que alimentam o contador progressivo de lendários (+0,2 p.p. por não-lendário visto).",
    };
  }

  if (highRarityNeeded && !canAffordNow) {
    return {
      shouldPin: true,
      exceptionReason: "high_rarity_unaffordable",
      legendarySlotLossFraction: REROLL_EMPIRICAL_SOURCE.pinSlotRemovalFraction,
      progressiveLegendaryStepPp:
        REROLL_EMPIRICAL_SOURCE.progressiveLegendaryStepPp,
      layer: "recomendação",
      evidenceLayer: "empírico",
      reason:
        "[recomendação] Exceção válida para pin: augment de raridade alta necessário e ainda inacessível. [empírico] Sem isso, pinar prejudica o contador progressivo de lendários (+0,2 p.p. por não-lendário visto; ~1/3 dos slots removidos).",
    };
  }

  return {
    shouldPin: false,
    exceptionReason: null,
    legendarySlotLossFraction: REROLL_EMPIRICAL_SOURCE.pinSlotRemovalFraction,
    progressiveLegendaryStepPp:
      REROLL_EMPIRICAL_SOURCE.progressiveLegendaryStepPp,
    layer: "recomendação",
    evidenceLayer: "empírico",
    reason:
      "[recomendação] Evite pinar. [empírico] Pinar remove ~1/3 dos slots que rolariam lendários e reduz augments não-lendários vistos (+0,2 p.p. por augment no contador progressivo). Exceções: desconto pesado ou raridade alta que você precisa e não pode pagar.",
  };
}
