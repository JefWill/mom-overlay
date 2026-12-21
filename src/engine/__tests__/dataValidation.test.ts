import { describe, expect, it } from "vitest";
import heroesDbRaw from "@data/heroes.json";
import antiquesDbRaw from "@data/antiques.json";
import routesDbRaw from "@data/routes.json";
import augmentsDbRaw from "@data/augments.json";
import strangeExchangeRaw from "@data/strange_exchange.json";
import { formatDataValidationReport, validateGameData } from "@/engine/dataValidation";
import type {
  AntiquesDatabase,
  AugmentsDatabase,
  HeroesDatabase,
  RoutesDatabase,
  StrangeExchangeDatabase,
} from "@/types/data";

/**
 * Allowlist temporária e explícita das lacunas conhecidas antes do OCR das cheat sheets.
 * Não esconder problemas: qualquer item ou herói novo fora desta lista fará o teste falhar.
 */
const KNOWN_ROUTE_ITEMS_OUTSIDE_CATALOG = [
  "aghanims_scepter",
  "aghanims_shard",
  "arcane_boots",
  "blade_mail",
  "blink_dagger",
  "daedalus",
  "euls_scepter",
  "guardian_greaves",
  "kaya_and_sange",
  "octarine_core",
  "satanic",
  "shivas_guard",
];

const KNOWN_PASSIVE_ITEMS_OUTSIDE_CATALOG = [
  "assault_cuirass",
  "butterfly",
  "daedalus",
  "desolator",
  "heart_of_tarrasque",
  "kaya_and_sange",
  "kaya_and_yasha",
  "sange_and_yasha",
  "skadi",
];

const KNOWN_HEROES_WITHOUT_ROUTES = [
  "bex_and_bogg",
  "crystal_maiden",
  "dark_seer",
  "drow_ranger",
  "gyrocopter",
  "invoker",
  "juggernaut",
  "lina",
  "luna",
  "phantom_assassin",
  "queen_of_pain",
  "sand_king",
  "slark",
  "sven",
  "templar_assassin",
  "ursa",
  "viper",
  "weaver",
  "windranger",
  "witch_doctor",
];

function cloneBundle() {
  return {
    heroes: structuredClone(heroesDbRaw) as HeroesDatabase,
    antiques: structuredClone(antiquesDbRaw) as AntiquesDatabase,
    routes: structuredClone(routesDbRaw) as unknown as RoutesDatabase,
    augments: structuredClone(augmentsDbRaw) as AugmentsDatabase,
    strangeExchange: structuredClone(strangeExchangeRaw) as StrangeExchangeDatabase,
  };
}

describe("Validação e Proveniência dos Dados (data/*.json)", () => {
  it("não possui erros estruturais críticos e expõe explicitamente as lacunas conhecidas", () => {
    const report = validateGameData();

    expect(report.hardErrors).toEqual([]);
    expect(report.summary.routeItemsMissingFromCatalog).toEqual(
      KNOWN_ROUTE_ITEMS_OUTSIDE_CATALOG
    );
    expect(report.summary.passiveItemsMissingFromCatalog).toEqual(
      KNOWN_PASSIVE_ITEMS_OUTSIDE_CATALOG
    );
    expect(report.summary.heroesWithoutRoutes).toEqual(KNOWN_HEROES_WITHOUT_ROUTES);
    expect(report.summary.filesWithoutVerifiedProvenance).toEqual([
      "heroes.json",
      "antiques.json",
      "routes.json",
      "augments.json",
      "strange_exchange.json",
    ]);

    const formatted = formatDataValidationReport(report);
    expect(formatted).toContain("Erros estruturais críticos (hardErrors): 0");
    expect(formatted).toContain("base NÃO verificada");
    expect(formatted).toContain("aghanims_scepter");
    expect(formatted).toContain("crystal_maiden");
  });

  it("detecta IDs duplicados, divergência de patch e referências quebradas", () => {
    const broken = cloneBundle();
    broken.routes.patch = "7.42b";
    broken.heroes.heroes.push({ ...broken.heroes.heroes[0] });
    broken.heroes.heroes[0].allowed_antiques.push("antiguidade_inexistente");
    broken.antiques.antiques[0].components.push("componente_inexistente");
    broken.routes.routes[0].hero_id = "heroi_fantasma";

    const report = validateGameData(broken);
    const codes = new Set(report.hardErrors.map((e) => e.code));

    expect(codes.has("patch_mismatch")).toBe(true);
    expect(codes.has("duplicate_id")).toBe(true);
    expect(codes.has("broken_reference")).toBe(true);
  });
});
