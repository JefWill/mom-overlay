import type {
  AntiquesDatabase,
  AugmentsDatabase,
  HeroesDatabase,
  ItemsDatabase,
  RoutesDatabase,
  SouvenirsDatabase,
  StrangeExchangeDatabase,
} from "@/types/data";

export interface GameDataBundle {
  heroes: HeroesDatabase;
  souvenirs: SouvenirsDatabase;
  items: ItemsDatabase;
  antiques: AntiquesDatabase;
  routes: RoutesDatabase;
  augments: AugmentsDatabase;
  strangeExchange: StrangeExchangeDatabase;
}

export interface DataValidationIssue {
  code:
    | "duplicate_id"
    | "patch_mismatch"
    | "legacy_patch_unreconciled"
    | "roster_count_mismatch"
    | "non_canonical_hero"
    | "broken_reference"
    | "forbidden_route_antique"
    | "empty_unverified_pool_trap"
    | "allowed_antiques_count_mismatch"
    | "invalid_provenance"
    | "empirical_field_in_catalog"
    | "unverified_antique_pool"
    | "unverified_antique"
    | "missing_antique_slots_or_roles"
    | "unknown_gsi_name"
    | "missing_item_cost"
    | "unverified_core_item_icon"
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
    canonicalHeroCount: number;
    verifiedSliceHeroes: string[];
    verifiedAntiquePoolHeroes: string[];
    reconciledAntiquesCount: number;
    unverifiedAntiques: string[];
    antiquesMissingSlotsOrRoles: string[];
    unverifiedHeroes: string[];
    heroesWithUnverifiedAntiquePool: string[];
    heroesWithUnknownGsiName: string[];
    itemsWithNullCost: string[];
    unverifiedCoreItemIconCount: number;
    routeItemsMissingFromCatalog: string[];
    passiveItemsMissingFromCatalog: string[];
    heroesWithoutRoutes: string[];
    filesWithoutVerifiedProvenance: string[];
  };
}

export function validateGameDataCore(bundle: GameDataBundle): DataValidationReport;
export function formatDataValidationReport(report: DataValidationReport): string;
