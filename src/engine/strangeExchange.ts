import strangeExchangeRaw from "@data/strange_exchange.json";
import type { StrangeExchangeDatabase, StrangeExchangeNode } from "@/types/data";
import type {
  StrangeExchangeAllocation,
  StrangeExchangeOptions,
} from "@/types/engine";

const seDb = strangeExchangeRaw as StrangeExchangeDatabase;

export function getStrangeExchangeData(): StrangeExchangeDatabase {
  return seDb;
}

/**
 * Fórmula oficial de custo em Cogs para comprar pontos do Strange Exchange:
 * custo(p) = 20 + 2p, onde p é o índice 0-based do ponto sendo adquirido.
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

/**
 * Otimizador determinístico do Strange Exchange (Pré-Run):
 * - Prioridade 1: Power 1–3 (3 pts)
 * - Prioridade 2: Shop 1–4 (6 pts)
 * - Trava padrão: Fortune nunca ultrapassa rank 4 (a menos que allowHighFortuneForAugmentStack = true)
 * - Trava de Capstones: nenhum nó R8 (6 pts) é recomendado enquanto availablePoints < 30
 */
export function optimizeStrangeExchange(
  rawAvailablePoints: number,
  options: StrangeExchangeOptions = {}
): StrangeExchangeAllocation {
  const availablePoints = Math.max(
    0,
    Math.min(seDb.total_points, Math.floor(rawAvailablePoints))
  );
  const allowHighFortune = Boolean(options.allowHighFortuneForAugmentStack);
  const preferredStyle = options.preferredStyle ?? "balanced";
  const capstonesLocked = availablePoints < 30;

  const nodeMap = new Map<string, StrangeExchangeNode>();
  const trackRanks: Record<string, number> = {};
  for (const track of seDb.tracks) {
    trackRanks[track.id] = 0;
    for (const node of track.nodes) {
      nodeMap.set(node.id, node);
    }
  }

  // Ordem de prioridade comprovada do evento
  const stylePrimary =
    preferredStyle === "magic"
      ? ["spells", "discounts", "survival", "resources", "attack"]
      : preferredStyle === "physical"
      ? ["attack", "discounts", "survival", "resources", "spells"]
      : ["discounts", "resources", "survival", "spells", "attack"];

  const priorityQueue: Array<{ track: string; upToRank: number }> = [
    // Prioridade 1: Power 1–3 (3 pts)
    { track: "power", upToRank: 3 },
    // Prioridade 2: Shop 1–4 (6 pts)
    { track: "shop", upToRank: 4 },
    // Economia + base de sobrevivência/dano (R1–R3 custam apenas 1 pt cada)
    ...stylePrimary.map((track) => ({ track, upToRank: 3 })),
    // Fortune até R4 (limite seguro sem inflacionar loja)
    { track: "fortune", upToRank: 4 },
    // Shop R5–R7 para maximizar ofertas
    { track: "shop", upToRank: 7 },
    // Power R4–R7
    { track: "power", upToRank: 7 },
    // Demais trilhas R4–R7
    ...stylePrimary.map((track) => ({ track, upToRank: 7 })),
    // Fortune R5–R7 apenas se o toggle de Augment Stack estiver liberado
    ...(allowHighFortune ? [{ track: "fortune", upToRank: 7 }] : []),
    // Capstones R8 (liberados somente com >= 30 pontos)
    { track: "shop", upToRank: 8 },
    { track: "power", upToRank: 8 },
    ...stylePrimary.map((track) => ({ track, upToRank: 8 })),
    ...(allowHighFortune ? [{ track: "fortune", upToRank: 8 }] : []),
  ];

  let spentPoints = 0;
  const selectedNodes: string[] = [];

  for (const step of priorityQueue) {
    for (let rank = trackRanks[step.track] + 1; rank <= step.upToRank; rank += 1) {
      if (step.track === "fortune" && rank > 4 && !allowHighFortune) {
        break;
      }
      if (rank === 8 && capstonesLocked) {
        break;
      }
      const node = nodeMap.get(`${step.track}_${rank}`);
      if (!node) break;
      if (spentPoints + node.cost > availablePoints) {
        break;
      }
      spentPoints += node.cost;
      trackRanks[step.track] = rank;
      selectedNodes.push(node.id);
    }
  }

  const warnings: string[] = [];
  if (!allowHighFortune) {
    warnings.push(
      "Trava ativa: Fortune limitado a R4 (Luck não aumenta os 1% base de Lendários e inflaciona preços na loja)."
    );
  }
  if (capstonesLocked) {
    warnings.push(
      "Capstones (R8 • 6 pts) bloqueados abaixo de 30 pontos totais para priorizar eficiência por ponto."
    );
  }

  const milestones = [
    { targetPoints: 3, label: "Power 1–3 completo" },
    { targetPoints: 9, label: "Power 1–3 + Shop 1–4 completo" },
    { targetPoints: 18, label: "Base econômica + sobrevivência (R1–R3)" },
    { targetPoints: 30, label: "Desbloqueio eficiente de Capstones (R8)" },
    { targetPoints: 60, label: "Trilhas principais R1–R7 + 2 Capstones" },
    { targetPoints: 146, label: "Grade 8×8 completa" },
  ];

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
    remainingPoints: availablePoints - spentPoints,
    selectedNodes,
    trackRanks,
    fortuneCappedAt4: !allowHighFortune,
    capstonesLocked,
    warnings,
    nextMilestone,
  };
}
