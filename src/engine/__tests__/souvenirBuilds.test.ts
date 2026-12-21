import { describe, expect, it } from "vitest";
import heroesDbRaw from "@data/heroes.json";
import souvenirsDbRaw from "@data/souvenirs.json";
import itemsDbRaw from "@data/items.json";
import antiquesDbRaw from "@data/antiques.json";
import routesDbRaw from "@data/routes.json";
import augmentsDbRaw from "@data/augments.json";
import strangeExchangeRaw from "@data/strange_exchange.json";
import {
  getBuildForSouvenir,
  getRoutesForHero,
  getSouvenirPivotNote,
  validateGameData,
} from "@/engine";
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

describe("Per-souvenir dynamic builds", () => {
  it("resolves verified souvenir-specific builds for Kunkka, Legion Commander, and Sniper", () => {
    const kunkkaAxe = getBuildForSouvenir("kunkka", "axe_souvenir");
    expect(kunkkaAxe.isSouvenirSpecific).toBe(true);
    expect(kunkkaAxe.coreItemIds).toEqual([
      "assault_cuirass",
      "aghanims_scepter",
      "shivas_guard",
      "octarine_core",
    ]);
    expect(kunkkaAxe.augmentToChase).toBe("Tidal Wave");
    expect(kunkkaAxe.overallWinRatePct).toBe(46);
    expect(kunkkaAxe.harlequinPlusWinRatePct).toBe(23);
    expect(kunkkaAxe.souvenirRunsText).toBe("97 runs");

    const kunkkaGrimoire = getBuildForSouvenir("kunkka", "skeletal_grimoire");
    expect(kunkkaGrimoire.isSouvenirSpecific).toBe(true);
    expect(kunkkaGrimoire.coreItemIds).toEqual([
      "daedalus",
      "satanic",
      "vladmirs_offering",
    ]);
    expect(kunkkaGrimoire.unverifiedCoreItemSlots).toHaveLength(1);
    expect(kunkkaGrimoire.unverifiedCoreItemSlots[0].slot).toBe(3);

    const lcWarhorn = getBuildForSouvenir("legion_commander", "commanders_warhorn");
    expect(lcWarhorn.isSouvenirSpecific).toBe(true);
    expect(lcWarhorn.coreItemIds).toEqual([
      "watchers_gaze",
      "daedalus",
      "satanic",
      "assault_cuirass",
    ]);
    expect(lcWarhorn.augmentToChase).toBe("Overwhelming Odds");
    expect(lcWarhorn.souvenirRunsText).toBe("1.4k runs");
    expect(lcWarhorn.overallWinRatePct).toBe(42);
    expect(lcWarhorn.harlequinPlusWinRatePct).toBe(36);

    const sniperZaru = getBuildForSouvenir("sniper", "zaru_kina_cape");
    expect(sniperZaru.isSouvenirSpecific).toBe(true);
    expect(sniperZaru.coreItemIds).toEqual([
      "watchers_gaze",
      "treads_of_ermacor",
      "desolator",
      "monkey_king_bar",
    ]);
    expect(sniperZaru.augmentToChase).toBe("Take Aim");
    expect(sniperZaru.overallWinRatePct).toBe(39);
    expect(sniperZaru.harlequinPlusWinRatePct).toBe(28);

    const sniperGatling = getBuildForSouvenir("sniper", "gatling_core");
    expect(sniperGatling.isSouvenirSpecific).toBe(true);
    expect(sniperGatling.coreItemIds).toEqual(["daedalus", "satanic", "butterfly"]);
    expect(sniperGatling.unverifiedCoreItemSlots).toHaveLength(1);
    expect(sniperGatling.unverifiedCoreItemSlots[0].slot).toBe(4);
    expect(sniperGatling.augmentToChase).toBe("Concussive Grenade");
  });

  it("falls back gracefully to the route default when souvenir has no specific build", () => {
    const kunkkaDefault = getBuildForSouvenir("kunkka", "tiny_boat");
    expect(kunkkaDefault.isSouvenirSpecific).toBe(false);
    expect(kunkkaDefault.build).toBeNull();
    expect(kunkkaDefault.route?.id).toBe("kunkka_captains_wheel_empirical");
    expect(kunkkaDefault.coreItemIds).toEqual([
      "kaya",
      "shivas_guard",
      "vladmirs_offering",
      "octarine_core",
    ]);
    expect(kunkkaDefault.souvenirRunsText).toBe("1.2k runs");

    const nullSouvenir = getBuildForSouvenir("sniper", null);
    expect(nullSouvenir.isSouvenirSpecific).toBe(false);
    expect(nullSouvenir.coreItemIds).toEqual([
      "daedalus",
      "treads_of_ermacor",
      "satanic",
      "aghanims_scepter",
    ]);

    const unverifiedHero = getBuildForSouvenir("axe", "any_souvenir");
    expect(unverifiedHero.route).toBeNull();
    expect(unverifiedHero.isSouvenirSpecific).toBe(false);
    expect(unverifiedHero.coreItemIds).toEqual([]);
  });

  it("returns concise specific-build note in getSouvenirPivotNote and keeps generic fallback", () => {
    const kunkkaRoute = getRoutesForHero("kunkka")[0];

    expect(getSouvenirPivotNote(kunkkaRoute, kunkkaRoute.starting_souvenir_id)).toBeNull();
    expect(getSouvenirPivotNote(kunkkaRoute, "axe_souvenir")).toBe(
      'Build específica ativa para "Axe".'
    );
    expect(getSouvenirPivotNote(kunkkaRoute, "tiny_boat")).toContain(
      'Souvenir alterado para "tiny_boat".'
    );

    const sniperRoute = getRoutesForHero("sniper")[0];
    expect(getSouvenirPivotNote(sniperRoute, "zaru_kina_cape")).toBe(
      'Build específica ativa para "Zaru\'Kina Cape".'
    );
  });

  it("validates route.souvenir_builds strictly in validateGameData", () => {
    const baseline = validateGameData();
    expect(baseline.hardErrors).toEqual([]);

    const brokenDup = cloneBundle();
    const kRoute = brokenDup.routes.routes.find((r) => r.hero_id === "kunkka")!;
    kRoute.souvenir_builds!.push(structuredClone(kRoute.souvenir_builds![0]));
    expect(
      validateGameData(brokenDup).hardErrors.some(
        (e) => e.code === "duplicate_id" && e.subject.includes("souvenir_builds")
      )
    ).toBe(true);

    const brokenSouvenirRef = cloneBundle();
    const lcRoute = brokenSouvenirRef.routes.routes.find((r) => r.hero_id === "legion_commander")!;
    lcRoute.souvenir_builds![0].souvenir_id = "souvenir_inexistente";
    expect(
      validateGameData(brokenSouvenirRef).hardErrors.some(
        (e) => e.code === "broken_reference" && e.subject.includes("souvenir_inexistente")
      )
    ).toBe(true);

    const brokenItemRef = cloneBundle();
    const sRoute = brokenItemRef.routes.routes.find((r) => r.hero_id === "sniper")!;
    sRoute.souvenir_builds![0].core_item_ids_verified.push("item_nao_existe");
    expect(
      validateGameData(brokenItemRef).hardErrors.some(
        (e) => e.code === "broken_reference" && e.subject.includes("core_item_ids_verified")
      )
    ).toBe(true);

    const brokenProv = cloneBundle();
    const kProvRoute = brokenProv.routes.routes.find((r) => r.hero_id === "kunkka")!;
    kProvRoute.souvenir_builds![0].provenance.evidence = [];
    expect(
      validateGameData(brokenProv).hardErrors.some(
        (e) => e.code === "invalid_provenance" && e.subject.includes("souvenir_builds")
      )
    ).toBe(true);
  });
});
