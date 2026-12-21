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
