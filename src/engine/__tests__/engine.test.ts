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
    expect(getHeroById("kunkka")?.allowed_antiques_count_observed).toBe(14);
    expect(getHeroById("legion_commander")?.allowed_antiques_count_observed).toBe(15);
    expect(getHeroById("sniper")?.allowed_antiques_count_observed).toBe(16);

    for (const hero of heroes) {
      expect(hero.allowed_antiques).toBeNull();
      expect(hero.allowed_antiques_status).toBe("unverified");
      expect(isHeroAntiquePoolVerified(hero)).toBe(false);
    }

    const unverified = heroes.filter(
      (h) => h.provenance.verification_status === "unverified"
    );
    expect(unverified).toHaveLength(28);
    for (const h of unverified) {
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
    expect(items.length).toBe(14);
    expect(items.every((i) => i.cost === null)).toBe(true);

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
    expect(lcRoute.unverified_core_item_slots[0]?.slot).toBe(1);
    expect(lcRoute.unverified_core_item_slots[0]?.status).toBe("unverified_icon");

    const sniperRoute = getRoutesForHero("sniper")[0];
    expect(sniperRoute.empirical.souvenir_runs_text).toBe("2.2k runs");
    expect(sniperRoute.empirical.souvenir_runs_exact).toBeNull();
    expect(sniperRoute.unverified_core_item_slots[0]?.slot).toBe(2);
    expect(sniperRoute.unverified_core_item_slots[0]?.status).toBe("unverified_icon");
  });

  it("mantém intactos os catálogos legados de Antiguidades e Strange Exchange nesta rodada", () => {
    const antiques = getAllAntiques();
    const byId = new Map(antiques.map((a) => [a.id, a]));
    expect(byId.get("princes_knife")?.augment_slots).toBe(8);
    expect(byId.get("book_of_the_dead")?.augment_slots).toBe(2);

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

describe("Expansão Recursiva de Receitas (legado)", () => {
  it("expande Spell Prism recursivamente e abate itens do inventário GSI", () => {
    const withGsiItems = expandAntiqueRecipe("spell_prism", [
      "item_quickening_charm",
      "item_staff_of_wizardry",
    ]);
    expect(withGsiItems).not.toBeNull();
    expect(withGsiItems!.remainingCost).toBe(1800);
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

describe("Assistente de Loja: Pool Não Verificado, Penalidade -50% e Reserva", () => {
  it("não bloqueia antiguidades silenciosamente quando allowed_antiques é null/unverified", () => {
    const kunkkaRoute = getRoutesForHero("kunkka")[0];
    expect(getAllowedAntiquesRanked("kunkka", kunkkaRoute)).toEqual([]);

    const offerEval = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "kunkka",
      route: kunkkaRoute,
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
