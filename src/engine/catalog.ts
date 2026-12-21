import souvenirsDbRaw from "@data/souvenirs.json";
import itemsDbRaw from "@data/items.json";
import type {
  CatalogItemRecord,
  ItemsDatabase,
  SouvenirRecord,
  SouvenirsDatabase,
} from "@/types/data";

const souvenirsDb = souvenirsDbRaw as SouvenirsDatabase;
const itemsDb = itemsDbRaw as ItemsDatabase;

export function getAllSouvenirs(): SouvenirRecord[] {
  return souvenirsDb.souvenirs;
}

export function getSouvenirById(souvenirId: string): SouvenirRecord | undefined {
  return souvenirsDb.souvenirs.find((s) => s.id === souvenirId);
}

export function getAllCatalogItems(): CatalogItemRecord[] {
  return itemsDb.items;
}

export function getCatalogItemById(itemId: string): CatalogItemRecord | undefined {
  return itemsDb.items.find((i) => i.id === itemId);
}
