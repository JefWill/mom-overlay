import antiquesDbRaw from "@data/antiques.json";
import type { AntiqueRecord, AntiquesDatabase } from "@/types/data";
import type { ExpandedRecipeResult, RecipeComponentNode } from "@/types/engine";

const antiquesDb = antiquesDbRaw as AntiquesDatabase;

const antiqueById = new Map<string, AntiqueRecord>(
  antiquesDb.antiques.map((a) => [a.id, a])
);

export function getAllAntiques(): AntiqueRecord[] {
  return antiquesDb.antiques;
}

export function getAntiqueById(id: string): AntiqueRecord | undefined {
  return antiqueById.get(id);
}

export function getBaseItemById(id: string) {
  return antiquesDb.base_items[id];
}

const GSI_ITEM_ALIASES: Record<string, string> = {
  vladmir: "vladmirs_offering",
  greater_crit: "daedalus",
  ultimate_scepter: "aghanims_scepter",
  assault: "assault_cuirass",
  pers: "perseverance",
  lesser_crit: "crystalys",
  eagle: "eaglesong",
  relic: "sacred_relic",
  sobi_mask: "sages_mask",
  mantle: "mantle_of_intelligence",
  pipe: "pipe_of_insight",
  fairy_trinket: "fairys_trinket",
  angels_demise: "khanda",
  heart: "heart_of_tarrasque",
  skadi: "skadi",
  boots: "boots_of_speed",
  lifesteal: "morbid_mask",
  gloves: "gloves_of_haste",
  boots_of_elves: "band_of_elvenskin",
  robe: "robe_of_the_magi",
};

export function normalizeItemId(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/^item_/, "")
    .replace(/^dc_/, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return GSI_ITEM_ALIASES[cleaned] ?? cleaned;
}

/**
 * Expande recursivamente a receita de qualquer Antiguidade até os componentes base
 * compráveis na loja, cruzando com o inventário atual (GSI ou manual).
 */
export function expandAntiqueRecipe(
  targetId: string,
  ownedInventoryItems: string[] = []
): ExpandedRecipeResult | null {
  const normalizedTarget = normalizeItemId(targetId);
  const rootAntique = antiqueById.get(normalizedTarget);
  if (!rootAntique || !rootAntique.components || rootAntique.total_cost === null || rootAntique.recipe_cost === null) {
    return null;
  }

  // Contagem de itens possuídos para suportar componentes duplicados (ex.: 2x Mithril Hammer)
  const ownedCounts = new Map<string, number>();
  for (const raw of ownedInventoryItems) {
    const norm = normalizeItemId(raw);
    ownedCounts.set(norm, (ownedCounts.get(norm) ?? 0) + 1);
  }

  const consumeOwned = (id: string): boolean => {
    const current = ownedCounts.get(id) ?? 0;
    if (current > 0) {
      ownedCounts.set(id, current - 1);
      return true;
    }
    return false;
  };

  const baseComponents: ExpandedRecipeResult["baseComponents"] = [];

  const buildNode = (itemId: string, visited: Set<string>): RecipeComponentNode => {
    const antique = antiqueById.get(itemId);
    const alreadyOwned = consumeOwned(itemId);

    if (antique && antique.components && antique.total_cost !== null && !visited.has(itemId)) {
      const nextVisited = new Set(visited);
      nextVisited.add(itemId);

      // Se o jogador já possui a Antiguidade intermediária inteira, marca todos os filhos como cobertos
      const children = antique.components.map((compId) => {
        if (alreadyOwned) {
          return markSubtreeOwned(compId, nextVisited);
        }
        return buildNode(compId, nextVisited);
      });

      return {
        id: antique.id,
        name: antique.name,
        cost: antique.total_cost,
        isAntique: true,
        owned: alreadyOwned,
        children,
      };
    }

    const base = antiquesDb.base_items[itemId];
    const name = base?.name ?? formatFallbackName(itemId);
    const cost = base?.cost ?? 0;

    baseComponents.push({
      id: itemId,
      name,
      cost,
      owned: alreadyOwned,
    });

    return {
      id: itemId,
      name,
      cost,
      isAntique: false,
      owned: alreadyOwned,
      children: [],
    };
  };

  const markSubtreeOwned = (
    itemId: string,
    visited: Set<string>
  ): RecipeComponentNode => {
    const antique = antiqueById.get(itemId);
    if (antique && antique.components && antique.total_cost !== null && !visited.has(itemId)) {
      const nextVisited = new Set(visited);
      nextVisited.add(itemId);
      return {
        id: antique.id,
        name: antique.name,
        cost: antique.total_cost,
        isAntique: true,
        owned: true,
        children: antique.components.map((c) => markSubtreeOwned(c, nextVisited)),
      };
    }
    const base = antiquesDb.base_items[itemId];
    baseComponents.push({
      id: itemId,
      name: base?.name ?? formatFallbackName(itemId),
      cost: base?.cost ?? 0,
      owned: true,
    });
    return {
      id: itemId,
      name: base?.name ?? formatFallbackName(itemId),
      cost: base?.cost ?? 0,
      isAntique: false,
      owned: true,
      children: [],
    };
  };

  const tree = buildNode(rootAntique.id, new Set());

  const remainingCost = tree.owned
    ? 0
    : computeRemainingCost(tree, rootAntique.recipe_cost);

  return {
    targetId: rootAntique.id,
    targetName: rootAntique.name,
    totalCost: rootAntique.total_cost,
    remainingCost,
    baseComponents,
    tree,
  };
}

function computeRemainingCost(
  node: RecipeComponentNode,
  fallbackRecipeCost = 0
): number {
  if (node.owned) return 0;
  if (!node.isAntique) return node.cost;

  const antique = antiqueById.get(node.id);
  const recipeCost = antique?.recipe_cost ?? fallbackRecipeCost;
  const childrenRemaining = node.children.reduce(
    (sum, child) => sum + computeRemainingCost(child),
    0
  );
  return childrenRemaining + recipeCost;
}

/**
 * Retorna todos os IDs de componentes (intermediários e base) pertencentes à árvore de uma Antiguidade.
 */
export function getAllComponentIdsForAntique(targetId: string): Set<string> {
  const result = new Set<string>();
  const walk = (id: string, visited: Set<string>) => {
    const antique = antiqueById.get(id);
    if (!antique || visited.has(id)) return;
    visited.add(id);
    const recipeLists = antique.alt_recipes?.length
      ? antique.alt_recipes
      : antique.components
      ? [antique.components]
      : [];
    for (const list of recipeLists) {
      for (const comp of list) {
        result.add(comp);
        walk(comp, visited);
      }
    }
  };
  walk(normalizeItemId(targetId), new Set());
  return result;
}

function formatFallbackName(id: string): string {
  return id
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
