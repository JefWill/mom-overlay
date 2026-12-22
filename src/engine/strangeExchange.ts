import strangeExchangeRaw from "@data/strange_exchange.json";
import type { StrangeExchangeDatabase, StrangeExchangeNode } from "@/types/data";
import type {
  StrangeExchangeAllocation,
  StrangeExchangeOptions,
} from "@/types/engine";

const seDb = strangeExchangeRaw as StrangeExchangeDatabase;

/**
 * CAMADAS (sempre separadas — código, dados e UI):
 *  - L1 "regra":      regra determinística do jogo (custo por nó do JSON, fórmula de Cogs
 *                     20 + 2p, Capstones R8 travados abaixo de 30 pts).
 *  - L2 "empírico":   estatística do vídeo thewondercow (18/12/2026), patch 09/12/2026,
 *                     regressão do autor (NÃO é regra do jogo; não recalculada aqui).
 *  - L3 "recomendação": a ordem de compra derivada de L1 + L2.
 */
export type StrangeExchangeLayer = "regra" | "empírico" | "recomendação";

/** Metadados da evidência empírica (L2) usada pela recomendação. */
export const STRANGE_EXCHANGE_EMPIRICAL_SOURCE = {
  layer: "empírico" as const,
  channel: "thewondercow",
  videoDate: "2026-12-18",
  patch: "2026-12-09",
  /** Estágios de loja analisados no estudo de Fortune (doc 01, seção 7). */
  shopStagesSample: 279_532,
  /** Runs desse mesmo estudo. */
  runsSample: 32_095,
  /** Partidas parseadas citadas no título do vídeo. */
  playerGamesSample: 197_473,
} as const;

/** Texto curto para a UI: separa claramente regra x recomendação. */
export const STRANGE_EXCHANGE_LAYER_NOTE =
  "Regra do jogo: custos e fórmula de Cogs. Recomendação: empírica (vídeo 18/12/2026, n=197.473 partidas; 279.532 estágios de loja).";

export interface StrangeExchangeStep {
  nodeId: string;
  trackId: string;
  rank: number;
  /** Custo em pontos — L1 (data/strange_exchange.json). */
  cost: number;
  cumulativePoints: number;
  /** Camada que justifica ESTE passo (empírico = ordem do vídeo; recomendação = fallback). */
  layer: StrangeExchangeLayer;
  reason: string;
}

export interface StrangeExchangeRecommendationOptions extends StrangeExchangeOptions {
  /**
   * Fallback (L3, sem base empírica forte) para pontos além da ordem do vídeo.
   * "attack" = Attack até R8; "resources" = Resources até R8 (doc: "Otimizando além",
   * efeito comparado ≈ neutro). Padrão "none": sobra de pontos fica sem gastar.
   */
  beyondFallback?: "none" | "attack" | "resources";
}

export interface StrangeExchangeRecommendation extends StrangeExchangeAllocation {
  steps: StrangeExchangeStep[];
  /** Pontos que a ordem empírica do vídeo consome por completo (soma dos custos reais do JSON). */
  empiricalCorePoints: number;
  /** Pontos gastos pelo fallback L3 (fora da ordem empírica). */
  fallbackSpentPoints: number;
  layerNote: string;
  source: typeof STRANGE_EXCHANGE_EMPIRICAL_SOURCE;
}

export function getStrangeExchangeData(): StrangeExchangeDatabase {
  return seDb;
}

/**
 * [L1 regra] Fórmula oficial de custo em Cogs para comprar pontos do Strange Exchange:
 * custo(p) = 20 + 2p, onde p é o índice 0-based do ponto sendo adquirido
 * (verificado na tela: 27 -> 28 pontos custa 74).
 * Ex.: comprar 1 ponto saindo de 0 = 20 Cogs; comprar os 3 primeiros = 20 + 22 + 24 = 66 Cogs.
 */
export function calculateCogsForPoints(
  currentTotalPoints: number,
  pointsToBuy: number
): number {
  const start = Math.max(0, Math.floor(currentTotalPoints));
  const count = Math.max(0, Math.floor(pointsToBuy));
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const p = start + i;
    total += seDb.cogs_formula.base + seDb.cogs_formula.per_point_step * p;
  }
  return total;
}

type QueueStep = {
  track: string;
  upToRank: number;
  layer: StrangeExchangeLayer;
  why: string;
};

/**
 * [L2 empírico → L3 recomendação] Ordem do doc 01 (seção 9), na ordem exata:
 * Power 1–3 → Shop até 4 → Power até 7 → Resources até 2 → Fortune 4 + Spells 4 (intercalados).
 * Nunca: Survival 1–4, Fortune 5–8, Shop 5+.
 */
function buildEmpiricalQueue(): QueueStep[] {
  const steps: QueueStep[] = [
    { track: "power", upToRank: 3, layer: "empírico", why: "3 primeiros pontos em Power: ~+1 p.p. vs. pares (estatísticas brutas)" },
    { track: "shop", upToRank: 4, layer: "empírico", why: "até 9 pts, Shop até tier 4: ~+1 p.p. adicional (slot extra de oferta)" },
    { track: "power", upToRank: 7, layer: "empírico", why: "Power até tier 7: ~4% de vantagem total sobre outras builds" },
    { track: "resources", upToRank: 2, layer: "empírico", why: "Resources até tier 2: ganho pequeno (HP/mana)" },
  ];
  // Fortune 4 + Spells 4 intercalados rank a rank (ganho somado ~+0,5 p.p.)
  for (let r = 1; r <= 4; r += 1) {
    steps.push({ track: "fortune", upToRank: r, layer: "empírico", why: "Fortune até 4 e Spells até 4: ~+0,5 p.p. somados" });
    steps.push({ track: "spells", upToRank: r, layer: "empírico", why: "Fortune até 4 e Spells até 4: ~+0,5 p.p. somados" });
  }
  return steps;
}

/**
 * Recomendação empírica e transparente do Strange Exchange (substitui a heurística antiga).
 * Cada passo carrega o custo real (L1) e uma justificativa rotulada pela camada.
 * Nomes/assinaturas exportados continuam compatíveis: o retorno é um superconjunto de
 * StrangeExchangeAllocation.
 */
export function optimizeStrangeExchange(
  rawAvailablePoints: number,
  options: StrangeExchangeRecommendationOptions = {}
): StrangeExchangeRecommendation {
  const availablePoints = Math.max(
    0,
    Math.min(seDb.total_points, Math.floor(rawAvailablePoints))
  );
  const allowHighFortune = Boolean(options.allowHighFortuneForAugmentStack);
  const fallback = options.beyondFallback ?? "none";
  // [L1 regra] Capstones R8 travados abaixo de 30 pontos totais.
  const capstonesLocked = availablePoints < 30;

  const nodeMap = new Map<string, StrangeExchangeNode>();
  const trackRanks: Record<string, number> = {};
  for (const track of seDb.tracks) {
    trackRanks[track.id] = 0;
    for (const node of track.nodes) nodeMap.set(node.id, node);
  }

  let spentPoints = 0;
  let fallbackSpentPoints = 0;
  const selectedNodes: string[] = [];
  const steps: StrangeExchangeStep[] = [];

  const run = (q: QueueStep, isFallback: boolean) => {
    for (let rank = trackRanks[q.track] + 1; rank <= q.upToRank; rank += 1) {
      if (rank === 8 && capstonesLocked) break;
      const node = nodeMap.get(`${q.track}_${rank}`);
      if (!node) break;
      if (spentPoints + node.cost > availablePoints) break;
      spentPoints += node.cost;
      if (isFallback) fallbackSpentPoints += node.cost;
      trackRanks[q.track] = rank;
      selectedNodes.push(node.id);
      steps.push({
        nodeId: node.id,
        trackId: q.track,
        rank,
        cost: node.cost,
        cumulativePoints: spentPoints,
        layer: q.layer,
        reason: `[regra] custo ${node.cost} pt(s) • [${q.layer}] ${q.why}`,
      });
    }
  };

  const core = buildEmpiricalQueue();
  for (const q of core) run(q, false);

  if (allowHighFortune) {
    run(
      {
        track: "fortune",
        upToRank: 8,
        layer: "recomendação",
        why: "liberado manualmente (stack de Augments); o vídeo classifica Fortune 5–8 como pior espaço (~3% menos vitórias)",
      },
      true
    );
  }

  if (fallback !== "none") {
    run(
      {
        track: fallback,
        upToRank: 8,
        layer: "recomendação",
        why:
          fallback === "attack"
            ? "fallback opcional 'Otimizando além' (Attack até 8: sustain/lifesteal cedo); sem ganho medido"
            : "fallback opcional 'Otimizando além' (Resources até 8: vida extra); efeito ≈ neutro no vídeo",
      },
      true
    );
  }

  // Custo real da ordem empírica completa, derivado do JSON (L1) — sem número fixo.
  const empiricalCorePoints = core.reduce((acc, q, idx) => {
    const seen = core.slice(0, idx).some((p) => p.track === q.track && p.upToRank >= q.upToRank);
    if (seen) return acc;
    let prev = 0;
    for (let j = 0; j < idx; j += 1) if (core[j].track === q.track) prev = Math.max(prev, core[j].upToRank);
    let sum = 0;
    for (let r = prev + 1; r <= q.upToRank; r += 1) sum += nodeMap.get(`${q.track}_${r}`)?.cost ?? 0;
    return acc + sum;
  }, 0);

  const warnings: string[] = [
    "Camadas: [regra] custo por nó e fórmula de Cogs 20 + 2p; [empírico] ordem do vídeo thewondercow (18/12/2026, patch 09/12/2026, regressão do autor — não é regra do jogo); [recomendação] a ordem final.",
    "Nunca recomendado pelo vídeo: Survival 1–4, Fortune 5–8 e Shop 5+.",
  ];
  if (!allowHighFortune) {
    warnings.push(
      "[empírico] Fortune limitado a R4: luck não aumenta a taxa base de Lendários e Fortune 5–8 vence ~3% menos runs."
    );
  }
  if (capstonesLocked) {
    warnings.push(
      "[regra] Capstones (R8) bloqueados abaixo de 30 pontos totais."
    );
  }
  const remaining = availablePoints - spentPoints;
  if (remaining > 0 && availablePoints >= empiricalCorePoints) {
    warnings.push(
      `[recomendação] ${remaining} pt(s) sem uso: a ordem empírica termina em ${empiricalCorePoints} pts; depois disso os ganhos são marginais e o vídeo não indica destino. Opcional (sem evidência forte): Attack ou Resources até 8.`
    );
  } else if (remaining > 0) {
    warnings.push(
      `[regra] ${remaining} pt(s) não alocados porque o próximo nó da ordem custa mais que a sobra.`
    );
  }

  // Marcos (pontos reais pela soma de custos do JSON; L1)
  const milestones = [
    { targetPoints: 3, label: "Power 1–3 completo" },
    { targetPoints: 9, label: "Power 1–3 + Shop 1–4 completo" },
    { targetPoints: 18, label: "Power 1–7 + Shop 1–4 (empírico)" },
    { targetPoints: empiricalCorePoints, label: "Ordem empírica completa (Fortune 4 + Spells 4)" },
    { targetPoints: 146, label: "Grade 8×8 completa" },
  ]
    .filter((m, i, arr) => arr.findIndex((x) => x.targetPoints === m.targetPoints) === i)
    .sort((a, b) => a.targetPoints - b.targetPoints);

  const next = milestones.find((m) => m.targetPoints > availablePoints);
  const nextMilestone = next
    ? {
        targetPoints: next.targetPoints,
        pointsNeeded: next.targetPoints - availablePoints,
        cogsRequired: calculateCogsForPoints(
          availablePoints,
          next.targetPoints - availablePoints
        ),
        label: next.label,
      }
    : null;

  return {
    availablePoints,
    spentPoints,
    remainingPoints: remaining,
    selectedNodes,
    trackRanks,
    fortuneCappedAt4: !allowHighFortune,
    capstonesLocked,
    warnings,
    nextMilestone,
    steps,
    empiricalCorePoints,
    fallbackSpentPoints,
    layerNote: STRANGE_EXCHANGE_LAYER_NOTE,
    source: STRANGE_EXCHANGE_EMPIRICAL_SOURCE,
  };
}
