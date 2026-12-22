import { getCatalogItemById } from "./catalog";
import { getAntiqueById, getBaseItemById, normalizeItemId } from "./recipes";

/**
 * Resolves the verified gold cost of an item by checking:
 * 1. Normal items catalog (data/items.json)
 * 2. Antiques catalog (data/antiques.json -> antiques[])
 * 3. Base recipe components (data/antiques.json -> base_items)
 *
 * Returns null if the item is not found or its cost is unverified/null.
 */
export function getItemCost(id: string): number | null {
  const normalized = normalizeItemId(id);
  if (!normalized) return null;

  const catalogItem = getCatalogItemById(normalized);
  if (catalogItem && catalogItem.cost !== null) {
    return catalogItem.cost;
  }

  const antique = getAntiqueById(normalized);
  if (antique && antique.total_cost !== null) {
    return antique.total_cost;
  }

  const baseItem = getBaseItemById(normalized);
  if (baseItem && typeof baseItem.cost === "number") {
    return baseItem.cost;
  }

  return null;
}
