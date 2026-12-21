import type { DifficultyProfile } from "@/types/engine";

const TIER_NAMES: Record<number, string> = {
  1: "Clown",
  2: "Joker",
  3: "Jester",
  4: "Harlequin",
  5: "Puppet King",
  6: "Insanity",
};

/**
 * Calcula todos os parâmetros determinísticos de escalada de dificuldade (Tiers 1–6+).
 * Regras Patch 7.42a/7.42b:
 * - Vida extra: 500g (T1), 600g (T2), 700g (T3), 800g (T4+)
 * - Rollover: 100% (T1), 95% (T2), 90% (T3), 85% (T4), 80% (T5), 75% (T6+)
 * - Escala geral: +9% HP e +6% dano inimigo por nível
 * - Tier 4+: Encore Fase 2 sem Shrine + Magic Resist (+3%/nv Automaton, +6%/nv Chefe Final)
 * - Tier 6+ Insanity: +3% HP / +2% dano por vitória + portal secreto Aghanim
 * - Caixa de Resgate do Cogliacci: 30.000 + 2.000 * nível
 */
export function getDifficultyProfile(
  rawTier: number,
  insanityWins = 0
): DifficultyProfile {
  const tier = Math.max(1, Math.floor(rawTier));
  const wins = tier >= 6 ? Math.max(0, Math.floor(insanityWins)) : 0;

  const extraLifeGold =
    tier === 1 ? 500 : tier === 2 ? 600 : tier === 3 ? 700 : 800;

  const goldRolloverPct =
    tier === 1
      ? 100
      : tier === 2
      ? 95
      : tier === 3
      ? 90
      : tier === 4
      ? 85
      : tier === 5
      ? 80
      : 75;

  const name =
    tier >= 6
      ? wins > 0
        ? `Insanity (+${wins})`
        : TIER_NAMES[6]
      : TIER_NAMES[tier] ?? `Tier ${tier}`;

  const enemyHpBonusPct = (tier - 1) * 9 + wins * 3;
  const enemyDamageBonusPct = (tier - 1) * 6 + wins * 2;

  const automatonMagicResistPct = tier >= 4 ? tier * 3 : 0;
  const finalBossMagicResistPct = tier >= 4 ? tier * 6 : 0;

  const rescueBoxHp = 30000 + 2000 * tier;

  return {
    tier,
    name,
    extraLifeGold,
    goldRolloverPct,
    shrineFullReset: tier === 1,
    eldritchActive: tier >= 3,
    encorePhaseTwo: tier >= 4,
    doubleEldritchEnemies: tier >= 5,
    secretAghanimPortal: tier >= 6,
    enemyHpBonusPct,
    enemyDamageBonusPct,
    automatonMagicResistPct,
    finalBossMagicResistPct,
    rescueBoxHp,
    insanityWinsApplied: wins,
  };
}

/**
 * Automaton Curse: -30% HP máx. por morte com 0 vidas, limitado a -90%.
 */
export function getAutomatonCursePenaltyPct(zeroLifeDeaths: number): number {
  const deaths = Math.max(0, Math.floor(zeroLifeDeaths));
  return Math.min(90, deaths * 30);
}

/**
 * Verifica se o ouro atual cobre a reserva mínima de Vida Extra antes do chefe.
 */
export function checkExtraLifeReserve(
  currentGold: number,
  tier: number
): {
  requiredGold: number;
  hasEnough: boolean;
  deficit: number;
  alertMessage: string | null;
} {
  const { extraLifeGold, name } = getDifficultyProfile(tier);
  const hasEnough = currentGold >= extraLifeGold;
  const deficit = Math.max(0, extraLifeGold - currentGold);

  return {
    requiredGold: extraLifeGold,
    hasEnough,
    deficit,
    alertMessage: hasEnough
      ? null
      : `Reserve ${extraLifeGold}g para Vida Extra (${name}) antes do chefe (faltam ${deficit}g).`,
  };
}
