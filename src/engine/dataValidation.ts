import heroesDbRaw from "@data/heroes.json";
import souvenirsDbRaw from "@data/souvenirs.json";
import itemsDbRaw from "@data/items.json";
import antiquesDbRaw from "@data/antiques.json";
import routesDbRaw from "@data/routes.json";
import augmentsDbRaw from "@data/augments.json";
import strangeExchangeRaw from "@data/strange_exchange.json";
import type {
  AntiquesDatabase,
  AugmentsDatabase,
  HeroesDatabase,
  ItemsDatabase,
  RoutesDatabase,
  SouvenirsDatabase,
  StrangeExchangeDatabase,
} from "@/types/data";
import {
  formatDataValidationReport,
  validateGameDataCore,
  type DataValidationIssue,
  type DataValidationReport,
  type GameDataBundle,
} from "./dataValidationCore.mjs";

export type { DataValidationIssue, DataValidationReport, GameDataBundle };
export { formatDataValidationReport };

function defaultBundle(): GameDataBundle {
  return {
    heroes: heroesDbRaw as HeroesDatabase,
    souvenirs: souvenirsDbRaw as SouvenirsDatabase,
    items: itemsDbRaw as ItemsDatabase,
    antiques: antiquesDbRaw as AntiquesDatabase,
    routes: routesDbRaw as unknown as RoutesDatabase,
    augments: augmentsDbRaw as AugmentsDatabase,
    strangeExchange: strangeExchangeRaw as StrangeExchangeDatabase,
  };
}

export function validateGameData(bundle: GameDataBundle = defaultBundle()): DataValidationReport {
  return validateGameDataCore(bundle);
}
