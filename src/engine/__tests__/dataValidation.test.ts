import { describe, expect, it } from "vitest";
import heroesDbRaw from "@data/heroes.json";
import souvenirsDbRaw from "@data/souvenirs.json";
import itemsDbRaw from "@data/items.json";
import antiquesDbRaw from "@data/antiques.json";
import routesDbRaw from "@data/routes.json";
import augmentsDbRaw from "@data/augments.json";
import strangeExchangeRaw from "@data/strange_exchange.json";
import { formatDataValidationReport, validateGameData } from "@/engine/dataValidation";
import type {
  AntiquesDatabase,
  AugmentsDatabase,
  HeroesDatabase,
  ItemsDatabase,
  RoutesDatabase,
  SouvenirsDatabase,
  StrangeExchangeDatabase,
} from "@/types/data";

function cloneBundle() {
  return {
    heroes: structuredClone(heroesDbRaw) as HeroesDatabase,
    souvenirs: structuredClone(souvenirsDbRaw) as SouvenirsDatabase,
    items: structuredClone(itemsDbRaw) as ItemsDatabase,
    antiques: structuredClone(antiquesDbRaw) as AntiquesDatabase,
    routes: structuredClone(routesDbRaw) as unknown as RoutesDatabase,
    augments: structuredClone(augmentsDbRaw) as AugmentsDatabase,
    strangeExchange: structuredClone(strangeExchangeRaw) as StrangeExchangeDatabase,
  };
}

describe("Validação e Proveniência dos Dados v2 (data/*.json)", () => {
  it("não possui erros estruturais críticos e expõe honestamente as lacunas do vertical slice", () => {
    const report = validateGameData();

    expect(report.hardErrors).toEqual([]);
    expect(report.summary.canonicalHeroCount).toBe(31);
    expect(report.summary.verifiedSliceHeroes).toEqual([
      "arc_warden",
      "axe",
      "crystal_maiden",
      "dark_seer",
      "dawnbreaker",
      "dazzle",
      "gyrocopter",
      "kunkka",
      "legion_commander",
      "sniper",
    ]);
    expect(report.summary.unverifiedHeroes).toHaveLength(21);
    expect(report.summary.verifiedAntiquePoolHeroes).toEqual([
      "arc_warden",
      "axe",
      "crystal_maiden",
      "dark_seer",
      "dawnbreaker",
      "dazzle",
      "gyrocopter",
      "kunkka",
      "legion_commander",
      "sniper",
    ]);
    expect(report.summary.heroesWithUnverifiedAntiquePool).toHaveLength(21);
    expect(report.summary.reconciledAntiquesCount).toBe(31);
    expect(report.summary.unverifiedAntiques).toHaveLength(0);
    expect(report.summary.antiquesMissingSlotsOrRoles).toHaveLength(31);
    expect(report.summary.heroesWithUnknownGsiName).toEqual(["bex_and_bogg", "largo"]);
    expect(report.summary.heroesWithoutRoutes).toHaveLength(28);
    expect(report.summary.unverifiedCoreItemIconCount).toBe(0);
    expect(report.summary.itemsWithNullCost.length).toBe(0);
    expect(report.summary.filesWithoutVerifiedProvenance).toEqual([
      "heroes.json",
      "antiques.json",
      "augments.json",
      "strange_exchange.json",
    ]);

    const formatted = formatDataValidationReport(report);
    expect(formatted).toContain("Erros estruturais críticos (hardErrors): 0");
    expect(formatted).toContain("base NÃO concluída integralmente");
    expect(formatted).toContain("kunkka, legion_commander, sniper");
  });

  it("falha para herói fora do roster canônico e divergência de contagem", () => {
    const broken = cloneBundle();
    broken.heroes.heroes.push({
      ...broken.heroes.heroes[0],
      id: "drow_ranger",
      name: "Drow Ranger",
      gsi_name: "npc_dota_hero_drow_ranger",
    });

    const report = validateGameData(broken);
    const codes = new Set(report.hardErrors.map((e) => e.code));
    expect(codes.has("non_canonical_hero")).toBe(true);
    expect(codes.has("roster_count_mismatch")).toBe(true);
  });

  it("falha para referência quebrada, patch v2 divergente e ID duplicado", () => {
    const broken = cloneBundle();
    broken.routes.patch = "2026-12-10";
    broken.heroes.heroes.push({ ...broken.heroes.heroes[0] });
    broken.routes.routes[0].starting_souvenir_id = "souvenir_inexistente";
    broken.routes.routes[0].core_item_ids_verified.push("item_inexistente");
    broken.routes.routes[0].best_allies.push({ hero_id: "heroi_fantasma", delta_pp: 1.0 });
    broken.antiques.antiques[0].components!.push("componente_inexistente");

    const report = validateGameData(broken);
    const codes = new Set(report.hardErrors.map((e) => e.code));

    expect(codes.has("patch_mismatch")).toBe(true);
    expect(codes.has("duplicate_id")).toBe(true);
    expect(codes.has("broken_reference")).toBe(true);
  });

  it("falha para proveniência inválida em registro verificado", () => {
    const broken = cloneBundle();
    const kunkka = broken.heroes.heroes.find((h) => h.id === "kunkka")!;
    kunkka.provenance.evidence = [];
    kunkka.provenance.source_date = null;

    const report = validateGameData(broken);
    expect(report.hardErrors.some((e) => e.code === "invalid_provenance")).toBe(true);
  });

  it("falha para estatística empírica dentro de catálogo determinístico", () => {
    const broken = cloneBundle();
    (broken.items.items[0] as unknown as Record<string, unknown>).overall_win_rate_pct = 55;
    (broken.heroes.heroes[0] as unknown as Record<string, unknown>).delta_pp = 2.1;

    const report = validateGameData(broken);
    const empErrors = report.hardErrors.filter((e) => e.code === "empirical_field_in_catalog");
    expect(empErrors.length).toBeGreaterThanOrEqual(2);
  });

  it("falha para armadilha allowed_antiques: [] quando status é unverified", () => {
    const broken = cloneBundle();
    const axe = broken.heroes.heroes.find((h) => h.id === "axe")!;
    axe.allowed_antiques = [];
    axe.allowed_antiques_status = "unverified";

    const report = validateGameData(broken);
    expect(report.hardErrors.some((e) => e.code === "empty_unverified_pool_trap")).toBe(true);
  });

  it("falha quando allowed_antiques verified tem contagem divergente, ref não verificada ou proveniência incompleta", () => {
    const brokenCount = cloneBundle();
    const kunkka = brokenCount.heroes.heroes.find((h) => h.id === "kunkka")!;
    kunkka.allowed_antiques!.pop();
    expect(
      validateGameData(brokenCount).hardErrors.some(
        (e) => e.code === "allowed_antiques_count_mismatch"
      )
    ).toBe(true);

    const brokenRef = cloneBundle();
    const lc = brokenRef.heroes.heroes.find((h) => h.id === "legion_commander")!;
    lc.allowed_antiques![0] = "princes_knife";
    brokenRef.antiques.antiques.find((a) => a.id === "princes_knife")!.provenance.verification_status =
      "unverified"; // referência a antiguidade não verificada
    expect(
      validateGameData(brokenRef).hardErrors.some((e) => e.code === "broken_reference")
    ).toBe(true);

    const brokenProv = cloneBundle();
    const sniper = brokenProv.heroes.heroes.find((h) => h.id === "sniper")!;
    sniper.provenance.verification_status = "unverified";
    expect(
      validateGameData(brokenProv).hardErrors.some((e) => e.code === "invalid_provenance")
    ).toBe(true);

    const brokenAntiqueProv = cloneBundle();
    const ant = brokenAntiqueProv.antiques.antiques.find((a) => a.id === "spell_prism")!;
    ant.provenance.evidence = [];
    expect(
      validateGameData(brokenAntiqueProv).hardErrors.some((e) => e.code === "invalid_provenance")
    ).toBe(true);
  });
});
