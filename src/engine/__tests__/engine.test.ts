import { describe, expect, it } from "vitest";
import {
  calculateAugmentPriceInflation,
  calculateCogsForPoints,
  checkExtraLifeReserve,
  evaluateEldritchModifier,
  evaluateShopOffer,
  expandAntiqueRecipe,
  getAllAntiques,
  getAllCatalogItems,
  getAllHeroes,
  getAllRoutes,
  getAllSouvenirs,
  getAllowedAntiquesRanked,
  getAutomatonCursePenaltyPct,
  getBossTacticalBrief,
  getDifficultyProfile,
  getHeroByGsiName,
  getHeroById,
  getRerollAdvice,
  getRoutesForHero,
  getStrangeExchangeData,
  isHeroAntiquePoolVerified,
  normalizeItemId,
  optimizeStrangeExchange,
  validateItemSupportAugment,
} from "@/engine";

describe("Base de Dados v2 (Roster Canônico + Vertical Slice)", () => {
  it("possui exatamente 31 heróis canônicos, aliases aprovados e zero heróis fantasmas", () => {
    const heroes = getAllHeroes();
    expect(heroes).toHaveLength(31);

    expect(getHeroById("bex_and_bogg")?.aliases).toContain("Bex");
    expect(getHeroById("windranger")?.aliases).toContain("Windrunner");
    expect(getHeroById("drow_ranger")).toBeUndefined();
    expect(getHeroById("juggernaut")).toBeUndefined();

    // gsi_name nulo não quebra busca e não retorna falso positivo
    expect(getHeroByGsiName(null)).toBeUndefined();
    expect(getHeroByGsiName("npc_dota_hero_kunkka")?.id).toBe("kunkka");
    expect(getHeroByGsiName("npc_dota_hero_shredder")?.id).toBe("timbersaw");
    expect(getHeroByGsiName("npc_dota_hero_windrunner")?.id).toBe("windranger");

    // 3 heróis do slice verificados visualmente; 28 unverified sem souvenirs inventados
    const verified = heroes.filter(
      (h) => h.provenance.verification_status === "verified_from_image"
    );
    expect(verified.map((h) => h.id).sort()).toEqual([
      "kunkka",
      "legion_commander",
      "sniper",
    ]);
    expect(getHeroById("kunkka")?.allowed_antiques_count_observed).toBe(15);
    expect(getHeroById("legion_commander")?.allowed_antiques_count_observed).toBe(17);
    expect(getHeroById("sniper")?.allowed_antiques_count_observed).toBe(18);

    // Os 10 heróis verificados (slice + Lote 1) possuem pools allowed_antiques nominalmente verificados
    for (const id of [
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
    ]) {
      const hero = getHeroById(id)!;
      expect(hero.allowed_antiques_status).toBe("verified");
      expect(hero.allowed_antiques).toHaveLength(hero.allowed_antiques_count_observed!);
      expect(isHeroAntiquePoolVerified(hero)).toBe(true);
    }

    // Os 21 heróis ainda fora do slice/Lote 1 permanecem unverified sem souvenirs/pools inventados
    const unverified = heroes.filter(
      (h) => h.provenance.verification_status === "unverified"
    );
    expect(unverified).toHaveLength(21);
    for (const h of unverified) {
      expect(h.allowed_antiques).toBeNull();
      expect(h.allowed_antiques_status).toBe("unverified");
      expect(isHeroAntiquePoolVerified(h)).toBe(false);
      expect(h.known_souvenir_ids).toEqual([]);
      expect(h.attribute).toBeNull();
      expect(h.starter).toBeNull();
      expect(h.unlock_cogs).toBeNull();
    }
  });

  it("separa catálogos mínimos (souvenirs/items) e mantém 3 rotas empíricas no slice", () => {
    const souvenirs = getAllSouvenirs();
    expect(souvenirs.length).toBeGreaterThan(20);
    expect(souvenirs.every((s) => s.scope === "unknown")).toBe(true);

    const items = getAllCatalogItems();
    expect(items.length).toBe(40);
    expect(items.every((i) => i.cost !== null)).toBe(true);

    const routes = getAllRoutes();
    expect(routes).toHaveLength(3);
    expect(routes.map((r) => r.hero_id).sort()).toEqual([
      "kunkka",
      "legion_commander",
      "sniper",
    ]);

    const kunkkaRoute = getRoutesForHero("kunkka")[0];
    expect(kunkkaRoute.empirical.souvenir_runs_text).toBe("1.2k runs");
    expect(kunkkaRoute.empirical.souvenir_runs_exact).toBeNull();
    expect(kunkkaRoute.core_item_ids_verified).toEqual([
      "kaya",
      "shivas_guard",
      "vladmirs_offering",
      "octarine_core",
    ]);
    expect(kunkkaRoute.unverified_core_item_slots).toEqual([]);

    const lcRoute = getRoutesForHero("legion_commander")[0];
    expect(lcRoute.empirical.souvenir_runs_text).toBe("1.3k runs");
    expect(lcRoute.empirical.souvenir_runs_exact).toBeNull();
    expect(lcRoute.core_item_ids_verified).toEqual([
      "watchers_gaze",
      "daedalus",
      "vladmirs_offering",
      "satanic",
    ]);
    expect(lcRoute.unverified_core_item_slots).toEqual([]);

    const sniperRoute = getRoutesForHero("sniper")[0];
    expect(sniperRoute.empirical.souvenir_runs_text).toBe("2.2k runs");
    expect(sniperRoute.empirical.souvenir_runs_exact).toBeNull();
    expect(sniperRoute.core_item_ids_verified).toEqual([
      "daedalus",
      "treads_of_ermacor",
      "satanic",
      "aghanims_scepter",
    ]);
    expect(sniperRoute.unverified_core_item_slots).toEqual([]);
    expect(sniperRoute.augment_to_chase).toBe("Concussive Grenade");
  });

  it("normaliza aliases reais de itens GSI do Dota 2 para o catálogo interno", () => {
    expect(normalizeItemId("item_vladmir")).toBe("vladmirs_offering");
    expect(normalizeItemId("item_greater_crit")).toBe("daedalus");
    expect(normalizeItemId("item_ultimate_scepter")).toBe("aghanims_scepter");
    expect(normalizeItemId("item_dc_spell_prism")).toBe("spell_prism");
    expect(normalizeItemId("item_treads_of_ermacor")).toBe("treads_of_ermacor");
    expect(normalizeItemId("item_watchers_gaze")).toBe("watchers_gaze");
    expect(normalizeItemId("item_pers")).toBe("perseverance");
  });

  it("reconcilia todas as 31 antiguidades (24 do slice + 7 via catálogo público) sem augment_slots/roles inventados", () => {
    const antiques = getAllAntiques();
    expect(antiques).toHaveLength(31);
    const byId = new Map(antiques.map((a) => [a.id, a]));

    const reconciledFromImage = antiques.filter(
      (a) => a.provenance.verification_status === "verified_from_image"
    );
    const reconciledFromTracker = antiques.filter(
      (a) => a.provenance.verification_status === "verified_public_tracker"
    );
    expect(reconciledFromImage).toHaveLength(24);
    expect(reconciledFromTracker).toHaveLength(7);
    expect(reconciledFromTracker.map((a) => a.id).sort()).toEqual([
      "book_of_the_dead",
      "devils_will",
      "force_boots",
      "princes_knife",
      "trickster_cloak",
      "trident",
      "wand_of_the_brine",
    ]);
    for (const a of antiques) {
      expect(a.augment_slots).toBeNull();
      expect(a.roles).toBeNull();
      expect(a.total_cost).not.toBeNull();
      expect(a.components).not.toBeNull();
    }

    expect(byId.get("spell_prism")?.total_cost).toBe(5400);
    expect(byId.get("apex")?.alt_recipes).toHaveLength(3);
    expect(byId.get("vambrace")?.alt_recipes).toHaveLength(3);
    expect(byId.get("princes_knife")?.components).toEqual(["falcon_blade", "mage_slayer"]);
    expect(byId.get("princes_knife")?.total_cost).toBe(4700);
    expect(byId.get("trident")?.alt_recipes).toHaveLength(4);
    expect(byId.get("wand_of_the_brine")?.total_cost).toBe(5500);

    // Strange Exchange preservado intacto nesta rodada
    const se = getStrangeExchangeData();
    expect(se.tracks).toHaveLength(8);
    const totalNodes = se.tracks.reduce((acc, t) => acc + t.nodes.length, 0);
    const totalPts = se.tracks.reduce(
      (acc, t) => acc + t.nodes.reduce((s, n) => s + n.cost, 0),
      0
    );
    expect(totalNodes).toBe(64);
    expect(totalPts).toBe(146);
  });
});

describe("Escalada de Dificuldade e Reserva de Vida Extra", () => {
  it("calcula reserva de vida extra (500g–800g), rollover e Caixa de Resgate", () => {
    expect(getDifficultyProfile(1)).toMatchObject({
      name: "Clown",
      extraLifeGold: 500,
      goldRolloverPct: 100,
      shrineFullReset: true,
      eldritchActive: false,
      rescueBoxHp: 32000,
    });
    expect(getDifficultyProfile(4)).toMatchObject({
      name: "Harlequin",
      extraLifeGold: 800,
      goldRolloverPct: 85,
      encorePhaseTwo: true,
      rescueBoxHp: 38000,
    });
    expect(getDifficultyProfile(6, 2)).toMatchObject({
      secretAghanimPortal: true,
      goldRolloverPct: 75,
    });

    expect(getAutomatonCursePenaltyPct(0)).toBe(0);
    expect(getAutomatonCursePenaltyPct(2)).toBe(60);
    expect(getAutomatonCursePenaltyPct(5)).toBe(90);

    const lowGold = checkExtraLifeReserve(650, 4);
    expect(lowGold.hasEnough).toBe(false);
    expect(lowGold.deficit).toBe(150);
  });
});

describe("Expansão Recursiva de Receitas (Schema v2)", () => {
  it("expande Spell Prism e Prince's Knife reconciliadas", () => {
    const full = expandAntiqueRecipe("spell_prism", []);
    expect(full).not.toBeNull();
    expect(full!.totalCost).toBe(5400);
    expect(full!.remainingCost).toBe(5400);

    const withQuickening = expandAntiqueRecipe("spell_prism", ["item_quickening_charm"]);
    expect(withQuickening).not.toBeNull();
    // Quickening Charm (2000) possuído -> falta Ultimate Orb (2800) + recipe (600) = 3400
    expect(withQuickening!.remainingCost).toBe(3400);

    const princesKnife = expandAntiqueRecipe("princes_knife", []);
    expect(princesKnife).not.toBeNull();
    expect(princesKnife!.totalCost).toBe(4700);
  });
});

describe("Otimizador Strange Exchange (8×8 — lógica preservada nesta rodada)", () => {
  it("prioriza Power 1–3 e depois Shop 1–4, trava Fortune ≤ 4 e Capstones < 30 pts", () => {
    expect(optimizeStrangeExchange(3).trackRanks.power).toBe(3);
    expect(optimizeStrangeExchange(9).trackRanks.shop).toBe(4);
    expect(optimizeStrangeExchange(120).trackRanks.fortune).toBeLessThanOrEqual(4);
    expect(optimizeStrangeExchange(29).capstonesLocked).toBe(true);
    expect(calculateCogsForPoints(0, 3)).toBe(66);
  });
});

describe("Assistente de Loja: Pools Verificados, Pool Não Verificado, Penalidade -50% e Reserva", () => {
  it("aplica filtro estrito de allowed_antiques nos 3 heróis do slice", () => {
    const kunkkaRoute = getRoutesForHero("kunkka")[0];
    const lcRoute = getRoutesForHero("legion_commander")[0];
    const sniperRoute = getRoutesForHero("sniper")[0];

    expect(getAllowedAntiquesRanked("kunkka", kunkkaRoute)).toHaveLength(13);
    expect(getAllowedAntiquesRanked("legion_commander", lcRoute)).toHaveLength(15);
    expect(getAllowedAntiquesRanked("sniper", sniperRoute)).toHaveLength(13);

    const forbiddenForKunkka = evaluateShopOffer({
      offer: { itemId: "ballista", name: "Ballista", basePrice: 6500 },
      heroId: "kunkka",
      route: kunkkaRoute,
    });
    expect(forbiddenForKunkka.allowedForHero).toBe(false);
    expect(forbiddenForKunkka.verdict).toBe("avoid");

    const forbiddenForSniper = evaluateShopOffer({
      offer: { itemId: "arcanists_armor", name: "Arcanist's Armor", basePrice: 8250 },
      heroId: "sniper",
      route: sniperRoute,
    });
    expect(forbiddenForSniper.allowedForHero).toBe(false);
    expect(forbiddenForSniper.verdict).toBe("avoid");
  });

  it("não bloqueia antiguidades silenciosamente nos 21 heróis unverified", () => {
    expect(getAllowedAntiquesRanked("hoodwink", null)).toEqual([]);

    const offerEval = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 5400 },
      heroId: "hoodwink",
      route: null,
    });
    expect(offerEval.allowedForHero).toBeNull();
    expect(offerEval.verdict).toBe("unknown_pool");
    expect(offerEval.reasons.join(" ")).toContain("não verificado");
  });

  it("dispara alerta -50% e restringe must_buy para item core da rota quando sem ouro ou quebrando reserva", () => {
    const kunkkaRoute = getRoutesForHero("kunkka")[0];

    const affordableSafe = evaluateShopOffer({
      offer: { itemId: "octarine_core", name: "Octarine Core", basePrice: 4000 },
      heroId: "kunkka",
      route: kunkkaRoute,
      currentGold: 6000,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(affordableSafe.skipPenaltyWarning).toContain("-50%");
    expect(affordableSafe.buyNowAllowed).toBe(true);
    expect(affordableSafe.verdict).toBe("must_buy");

    const unaffordable = evaluateShopOffer({
      offer: { itemId: "octarine_core", name: "Octarine Core", basePrice: 4000 },
      heroId: "kunkka",
      route: kunkkaRoute,
      currentGold: 1200,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(unaffordable.affordable).toBe(false);
    expect(unaffordable.buyNowAllowed).toBe(false);
    expect(unaffordable.holdReason).toContain("Não comprar agora");
    expect(unaffordable.verdict).not.toBe("must_buy");

    const breaksReserve = evaluateShopOffer({
      offer: { itemId: "octarine_core", name: "Octarine Core", basePrice: 4000 },
      heroId: "kunkka",
      route: kunkkaRoute,
      currentGold: 4500,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(breaksReserve.affordable).toBe(true);
    expect(breaksReserve.breaksExtraLifeReserve).toBe(true);
    expect(breaksReserve.buyNowAllowed).toBe(false);
    expect(breaksReserve.holdReason).toContain("reserva de Vida Extra");
    expect(breaksReserve.verdict).not.toBe("must_buy");
  });

  it("calcula inflação por Augment pré-encaixado e disciplina de reroll", () => {
    expect(
      calculateAugmentPriceInflation(["common", "uncommon", "rare", "legendary", "eldritch"])
    ).toBe(2750);
    expect(getRerollAdvice(1, 2000, 500).allowReroll).toBe(false);
    expect(getRerollAdvice(3, 1200, 800).allowReroll).toBe(true);
  });
});

describe("Avaliador Eldritch, Validação de Item Extra Charge e Chefe Cogliacci", () => {
  it("classifica Eldritch conforme perfil conhecido e retorna null para unknown", () => {
    expect(evaluateEldritchModifier("eldritch_minus_attack_damage", "magic")?.severity).toBe(
      "acceptable"
    );
    expect(evaluateEldritchModifier("eldritch_minus_attack_damage", "physical")?.severity).toBe(
      "dangerous"
    );
    expect(evaluateEldritchModifier("eldritch_minus_attack_damage", "unknown")).toBeNull();
  });

  it("valida Item Extra Charge e Adjacent Amplifier", () => {
    expect(validateItemSupportAugment("item_extra_charge", "kaya_and_sange").valid).toBe(false);
    expect(validateItemSupportAugment("item_extra_charge", "euls_scepter").valid).toBe(true);
    expect(
      validateItemSupportAugment("adjacent_amplifier", "trickster_cloak").positioningTip
    ).toContain("ACIMA ou ABAIXO");
  });

  it("monta briefing tático do Cogliacci", () => {
    expect(getBossTacticalBrief(4).encoreWarning).toContain("Encore");
    expect(getBossTacticalBrief(6).aghanimPortalNote).toContain("Aghanim");
  });
});
