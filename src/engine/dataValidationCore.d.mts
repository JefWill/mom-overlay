import type {
  AntiquesDatabase,
  AugmentsDatabase,
  HeroesDatabase,
  RoutesDatabase,
  StrangeExchangeDatabase,
} from "@/types/data";

export interface GameDataBundle {
  heroes: HeroesDatabase;
  antiques: AntiquesDatabase;
  routes: RoutesDatabase;
  augments: AugmentsDatabase;
  strangeExchange: StrangeExchangeDatabase;
}

export interface DataValidationIssue {
  code:
    | "duplicate_id"
    | "patch_mismatch"
    | "broken_reference"
    | "forbidden_route_antique"
    | "route_item_missing_from_catalog"
    | "passive_item_missing_from_catalog"
    | "hero_without_route"
    | "missing_provenance";
  file: string;
  subject: string;
  message: string;
}

export interface DataValidationReport {
  patches: Record<string, string>;
  hardErrors: DataValidationIssue[];
  knownGaps: DataValidationIssue[];
  summary: {
    hardErrorCount: number;
    knownGapCount: number;
    routeItemsMissingFromCatalog: string[];
    passiveItemsMissingFromCatalog: string[];
    heroesWithoutRoutes: string[];
    filesWithoutVerifiedProvenance: string[];
  };
}

export function validateGameDataCore(bundle: GameDataBundle): DataValidationReport;
export function formatDataValidationReport(report: DataValidationReport): string;
