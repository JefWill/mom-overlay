import augmentsDbRaw from "@data/augments.json";
import routesDbRaw from "@data/routes.json";
import type {
  AugmentsDatabase,
  DamageProfile,
  EldritchModifierRecord,
  RouteRecord,
  RoutesDatabase,
} from "@/types/data";
import type {
  AugmentValidationResult,
  BossTacticalBrief,
  EldritchEvaluation,
} from "@/types/engine";
import { getSouvenirById } from "./catalog";
import { getDifficultyProfile } from "./difficulty";
import { normalizeItemId } from "./recipes";

const augmentsDb = augmentsDbRaw as AugmentsDatabase;
const routesDb = routesDbRaw as unknown as RoutesDatabase;

export function getAllRoutes(): RouteRecord[] {
  return routesDb.routes;
}

export function getRoutesForHero(heroId: string): RouteRecord[] {
  return routesDb.routes.filter((r) => r.hero_id === heroId);
}

export function getAllEldritchModifiers(): EldritchModifierRecord[] {
  return augmentsDb.eldritch_modifiers;
}

/**
 * Retorna orientação de adaptação ao vivo se o jogador trocar de Souvenir no meio da run.
 */
export function getSouvenirPivotNote(
  route: RouteRecord,
  activeSouvenir: string
): string | null {
  if (!activeSouvenir || activeSouvenir === route.starting_souvenir_id) {
    return null;
  }
  const verifiedBuild = route.souvenir_builds?.find(
    (b) => b.souvenir_id === activeSouvenir
  );
  if (verifiedBuild) {
    const souvenirName =
      getSouvenirById(activeSouvenir)?.name ?? activeSouvenir.replace(/_/g, " ");
    return `Build específica ativa para "${souvenirName}".`;
  }
  return (
    route.souvenir_pivots[activeSouvenir] ??
    `Souvenir alterado para "${activeSouvenir}". Mantenha os itens-chave compatíveis e priorize Augments alinhados ao novo Souvenir.`
  );
}

/**
 * Avalia um Augment Eldritch negativo conforme o damage_profile da rota ativa.
 * Retorna `null` se o modificador não existir ou se `damageProfile === "unknown"`.
 */
export function evaluateEldritchModifier(
  modifierId: string,
  damageProfile: DamageProfile
): EldritchEvaluation | null {
  if (damageProfile === "unknown") return null;
  const mod = augmentsDb.eldritch_modifiers.find((m) => m.id === modifierId);
  if (!mod) return null;

  const severity = mod.profile_severity[damageProfile];

  const recommendation =
    severity === "acceptable"
      ? `Aceitável para rota ${damageProfile.toUpperCase()}: penalidade com baixo impacto real; pode manter no socket.`
      : severity === "neutral"
      ? `Neutro para rota ${damageProfile.toUpperCase()}: tolerável no início, mas limpe antes do Cogliacci se sobrar ouro.`
      : `PERIGOSO para rota ${damageProfile.toUpperCase()}: evite travar no item principal ou remova o quanto antes.`;

  return {
    modifierId: mod.id,
    name: mod.name,
    damageProfile,
    severity,
    recommendation,
    cleanserHint:
      "Opções de limpeza: use Augment Cleanser no socket ou aplique a tática de comprar um item barato com o Eldritch e descartá-lo.",
  };
}

function normalizeAugmentId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

/**
 * Valida regras críticas de Augments de suporte:
 * - Alerta se Item Extra Charge for associado a item passivo / sem recarga
 * - Destaca posicionamento de Adjacent Amplifier diretamente acima/abaixo do Augment principal
 */
export function validateItemSupportAugment(
  augmentId: string,
  targetItemId: string
): AugmentValidationResult {
  const normAugment = normalizeAugmentId(augmentId);
  const normItem = normalizeItemId(targetItemId);

  if (normAugment === "item_extra_charge" || normAugment === "extra_charge") {
    const isPassive = augmentsDb.passive_or_no_cooldown_items.includes(normItem);
    if (isPassive) {
      return {
        valid: false,
        warning: `Item Extra Charge NÃO funciona em "${targetItemId}" (item sem recarga ativa). Mova para Eul's, Blink Dagger, Guardian Greaves ou Shiva's Guard.`,
        positioningTip: null,
      };
    }
    return {
      valid: true,
      warning: null,
      positioningTip:
        "Válido: +1 carga ativa (excelente em Eul's no 3-3, Blink Dagger e Guardian Greaves).",
    };
  }

  if (normAugment === "adjacent_amplifier") {
    return {
      valid: true,
      warning: null,
      positioningTip:
        "Posicione o Adjacent Amplifier diretamente ACIMA ou ABAIXO do seu Augment principal na coluna de sockets (ex.: Antiguidades de 6–8 sockets).",
    };
  }

  return {
    valid: true,
    warning: null,
    positioningTip: null,
  };
}

/**
 * [L2 empírico → L3 recomendação] Classifica augments Eldritch em misto vs. puro
 * conforme o resumo técnico do vídeo thewondercow (18/12/2026, patch 09/12/2026, seção 8).
 */
export type EldritchAugmentClassification = {
  kind: "mixed" | "pure";
  layer: "empírico";
  recommendation: "buy_if_useful" | "avoid_or_workaround";
  wrPenaltyLabel: string;
  title: string;
  message: string;
  workarounds: string[];
};

export function classifyEldritchAugment(
  isMixed: boolean
): EldritchAugmentClassification {
  if (isMixed) {
    return {
      kind: "mixed",
      layer: "empírico",
      recommendation: "buy_if_useful",
      wrPenaltyLabel: "nenhum impacto detectável na WR",
      title: "Eldritch Misto (positivo + Eldritch)",
      message:
        "[empírico] Sem penalidade detectável de win rate no vídeo (18/12/2026). [recomendação] Se você quer o bônus positivo, pode comprar — geralmente supera o custo.",
      workarounds: [],
    };
  }

  return {
    kind: "pure",
    layer: "empírico",
    recommendation: "avoid_or_workaround",
    wrPenaltyLabel: "< 1% de WR por item",
    title: "Eldritch Puro (ocupa o item inteiro)",
    message:
      "[empírico] Penalidade < 1% por item (mais visível em all stats, força, spell amp, move speed, HP máximo e custo). [recomendação] Evite ou contorne.",
    workarounds: [
      "Compre os componentes sem Eldritch — segurar parte da receita costuma oferecer o restante limpo em 2–3 lojas ou 2–3 rerolls.",
      "Use Augment Cleanser no socket ou descarte um item barato com o Eldritch.",
    ],
  };
}

export interface EncoreLivesEvaluation {
  teamLives: number;
  tier: number;
  /** [L1 regra] Encore (fase 2 sem Shrine) existe a partir do tier 4 (Harlequin). */
  encoreActive: boolean;
  /** [L2 empírico] Risco de entrar no Encore com <5 vidas (90%+ derrota). */
  encoreRisk: "critical" | "manageable" | "not_applicable";
  encoreWarning: string | null;
  /** [L2 empírico] Bosses dos estágios 1 e 2 com >=3 vidas (~85% sobrevivência). */
  stageBossSurvivalHint: string;
  /** [L2 empírico → L3 recomendação] Quando morrer vale a pena (doc 01, seção 11). */
  deathTradeoffNotes: {
    harlequinAndPuppetKing: string;
    insanity: string;
  };
  layerNote: string;
}

/**
 * Avalia vidas sobrando do time frente ao Encore e aos bosses dos estágios 1/2.
 * Separa regra de ativação do Encore (L1), estatísticas do vídeo (L2) e recomendação (L3).
 */
export function evaluateEncoreLives(
  teamLives: number,
  tier: number
): EncoreLivesEvaluation {
  const lives = Math.max(0, Math.floor(Number.isFinite(teamLives) ? teamLives : 0));
  const diff = getDifficultyProfile(tier);
  const encoreActive = diff.encorePhaseTwo;

  let encoreRisk: EncoreLivesEvaluation["encoreRisk"] = "not_applicable";
  let encoreWarning: string | null = null;

  if (encoreActive) {
    if (lives < 5) {
      encoreRisk = "critical";
      encoreWarning = `[empírico] Entrar no Encore com ${lives} vida(s) (< 5) = 90%+ de derrota. [recomendação] Jogue a Fase 1 com cautela e guarde vidas para as serras multidirecionais.`;
    } else {
      encoreRisk = "manageable";
      encoreWarning = `[empírico] ${lives} vidas ao entrar no Encore: acima do corte crítico de 5 vidas (evite perder vidas na Fase 1).`;
    }
  }

  const stageBossSurvivalHint =
    lives >= 3
      ? `[empírico] ${lives} vidas (≥ 3) ao entrar nos bosses dos estágios 1 e 2: ~85% de chance de sobreviver ao estágio (quem tem vidas foge se os aliados caírem).`
      : `[empírico] ${lives} vida(s) (< 3) ao entrar nos bosses dos estágios 1 e 2: abaixo da faixa de ~85% de sobrevivência. [recomendação] Priorize jogar seguro / fugir se necessário.`;

  return {
    teamLives: lives,
    tier: diff.tier,
    encoreActive,
    encoreRisk,
    encoreWarning,
    stageBossSurvivalHint,
    deathTradeoffNotes: {
      harlequinAndPuppetKing:
        "[empírico] Harlequin / Puppet King: vale 1 morte por 1 Eldritch, 2→3 estrelas ou boss estágio 1; 2 mortes pelo boss estágio 2; missão NPC = empate; 1→2 estrelas nunca vale.",
      insanity:
        "[empírico] Insanity: quase nada vale 1 morte; Eldritch = empate; vale 1 morte apenas por boss estágio 2 ou 3 estrelas.",
    },
    layerNote:
      "[regra] Encore ativo a partir de Harlequin (tier 4). [empírico] Percentuais do vídeo thewondercow (18/12/2026, patch 09/12/2026).",
  };
}

/**
 * Gera o resumo tático do Chefe Final (Cogliacci / Encore / Aghanim) para a dificuldade ativa.
 */
export function getBossTacticalBrief(
  tier: number,
  insanityWins = 0
): BossTacticalBrief {
  const diff = getDifficultyProfile(tier, insanityWins);

  return {
    tier: diff.tier,
    tierName: diff.name,
    rescueBoxHp: diff.rescueBoxHp,
    magicVsPhysicalNote:
      "Dano mágico tem eficácia ~3x maior contra a altíssima armadura física do Cogliacci (priorize rotas mágicas/puras ou redução de armadura).",
    wheelMechanics: [
      "Rodas em 50% e 25% de HP: tenha Blink Dagger ou Eul's Scepter prontos.",
      "Rodas verticais: posicione-se nos cantos laterais da arena.",
      "Rodas horizontais: recue para a entrada da arena.",
      `Caixa de Resgate do Cogliacci: ${diff.rescueBoxHp.toLocaleString("pt-BR")} HP neste tier.`,
    ],
    encoreWarning: diff.encorePhaseTwo
      ? `Tier ${diff.tier} (${diff.name}): Cogliacci ativa Fase 2 (Encore) SEM Shrine de cura entre fases e ganha +${diff.finalBossMagicResistPct}% Resistência Mágica.`
      : null,
    aghanimPortalNote: diff.secretAghanimPortal
      ? "Tier 6+ (Insanity): portal secreto para o chefe Aghanim habilitado após o Cogliacci."
      : null,
    extraLifeReserveGold: diff.extraLifeGold,
  };
}
