import { describe, expect, it } from "vitest";
import {
  calculateAugmentPriceInflation,
  calculateCogsForPoints,
  checkExtraLifeReserve,
  evaluateEldritchModifier,
  evaluateShopOffer,
  expandAntiqueRecipe,
  getAllAntiques,
  getAllHeroes,
  getAllRoutes,
  getAllowedAntiquesRanked,
  getAutomatonCursePenaltyPct,
  getBossTacticalBrief,
  getDifficultyProfile,
  getRerollAdvice,
  getRoutesForHero,
  getStrangeExchangeData,
  optimizeStrangeExchange,
  validateItemSupportAugment,
} from "@/engine";

describe("Integridade da Base de Dados Local (Patch 7.42a)", () => {
  it("possui exatamente 31 heróis (9 gratuitos + 22 desbloqueáveis) e pools exatos de Antiguidades", () => {
    const heroes = getAllHeroes();
    expect(heroes).toHaveLength(31);
    expect(heroes.filter((h) => h.starter)).toHaveLength(9);
    expect(heroes.filter((h) => !h.starter && h.unlock_cogs === 100)).toHaveLength(22);

    // 4 souvenirs exclusivos por herói; 5 para Invoker
    for (const hero of heroes) {
      if (hero.id === "invoker") {
        expect(hero.exclusive_souvenirs).toHaveLength(5);
      } else {
        expect(hero.exclusive_souvenirs).toHaveLength(4);
      }
    }

    const countAllowed = (antiqueId: string) =>
      heroes.filter((h) => h.allowed_antiques.includes(antiqueId)).length;

    expect(countAllowed("spell_prism")).toBe(31);
    expect(countAllowed("vambrace")).toBe(31);
    expect(countAllowed("apex")).toBe(31);
    expect(countAllowed("ballista")).toBe(12);
    expect(countAllowed("princes_knife")).toBe(12);
    expect(countAllowed("devils_will")).toBe(9);
    expect(countAllowed("khanda")).toBe(6);
  });

  it("possui slots exatos de Antiguidades e 11 rotas do meta pré-populadas", () => {
    const antiques = getAllAntiques();
    const byId = new Map(antiques.map((a) => [a.id, a]));
    expect(byId.get("princes_knife")?.augment_slots).toBe(8);
    expect(byId.get("treads_of_ermacor")?.augment_slots).toBe(7);
    expect(byId.get("trickster_cloak")?.augment_slots).toBe(7);
    expect(byId.get("arcanists_armor")?.augment_slots).toBe(7);
    expect(byId.get("trident")?.augment_slots).toBe(6);
    expect(byId.get("vermillion_robe")?.augment_slots).toBe(6);
    expect(byId.get("slippers_of_the_abyss")?.augment_slots).toBe(6);
    expect(byId.get("book_of_the_dead")?.augment_slots).toBe(2);

    const routes = getAllRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(11);
  });

  it("possui exatamente 8 trilhas × 8 nós (64 nós) somando 146 pontos no Strange Exchange", () => {
    const se = getStrangeExchangeData();
    expect(se.tracks).toHaveLength(8);
    const totalNodes = se.tracks.reduce((acc, t) => acc + t.nodes.length, 0);
    const totalPts = se.tracks.reduce(
      (acc, t) => acc + t.nodes.reduce((s, n) => s + n.cost, 0),
      0
    );
    expect(totalNodes).toBe(64);
    expect(totalPts).toBe(146);
    const spells = se.tracks.find((t) => t.id === "spells");
    expect(spells?.total_cost).toBe(20);
    expect(spells?.nodes.find((n) => n.rank === 6)?.cost).toBe(4);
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
    expect(getDifficultyProfile(3)).toMatchObject({
      name: "Jester",
      extraLifeGold: 700,
      goldRolloverPct: 90,
      eldritchActive: true,
      encorePhaseTwo: false,
      rescueBoxHp: 36000,
    });
    expect(getDifficultyProfile(4)).toMatchObject({
      name: "Harlequin",
      extraLifeGold: 800,
      goldRolloverPct: 85,
      encorePhaseTwo: true,
      automatonMagicResistPct: 12,
      finalBossMagicResistPct: 24,
      rescueBoxHp: 38000,
    });
    expect(getDifficultyProfile(6, 2)).toMatchObject({
      secretAghanimPortal: true,
      goldRolloverPct: 75,
      enemyHpBonusPct: 5 * 9 + 2 * 3,
      enemyDamageBonusPct: 5 * 6 + 2 * 2,
    });

    expect(getAutomatonCursePenaltyPct(0)).toBe(0);
    expect(getAutomatonCursePenaltyPct(2)).toBe(60);
    expect(getAutomatonCursePenaltyPct(5)).toBe(90);

    const lowGold = checkExtraLifeReserve(650, 4);
    expect(lowGold.hasEnough).toBe(false);
    expect(lowGold.deficit).toBe(150);
    expect(lowGold.alertMessage).toContain("800g");
  });
});

describe("Expansão Recursiva de Receitas de Antiguidades", () => {
  it("expande Spell Prism recursivamente até componentes base e abate itens do inventário GSI", () => {
    const full = expandAntiqueRecipe("spell_prism", []);
    expect(full).not.toBeNull();
    expect(full!.baseComponents.map((c) => c.id)).toEqual([
      "void_stone",
      "energy_booster",
      "staff_of_wizardry",
      "point_booster",
    ]);
    expect(full!.remainingCost).toBe(full!.totalCost);

    const withGsiItems = expandAntiqueRecipe("spell_prism", [
      "item_quickening_charm",
      "item_staff_of_wizardry",
    ]);
    expect(withGsiItems).not.toBeNull();
    // Quickening Charm (1800) + Staff of Wizardry (1000) já possuídos -> falta Point Booster (1200) + recipe (600) = 1800
    expect(withGsiItems!.remainingCost).toBe(1800);
    const ownedBase = withGsiItems!.baseComponents.filter((c) => c.owned);
    expect(ownedBase.map((c) => c.id)).toEqual([
      "void_stone",
      "energy_booster",
      "staff_of_wizardry",
    ]);
  });
});

describe("Otimizador Strange Exchange (8×8)", () => {
  it("prioriza Power 1–3 (3 pts) e depois Shop 1–4 (6 pts)", () => {
    const at3 = optimizeStrangeExchange(3);
    expect(at3.trackRanks.power).toBe(3);
    expect(at3.trackRanks.shop).toBe(0);

    const at9 = optimizeStrangeExchange(9);
    expect(at9.trackRanks.power).toBe(3);
    expect(at9.trackRanks.shop).toBe(4);
    expect(at9.spentPoints).toBe(9);
  });

  it("bloqueia Fortune > 4 por padrão e libera somente com toggle explícito", () => {
    const locked = optimizeStrangeExchange(120);
    expect(locked.trackRanks.fortune).toBeLessThanOrEqual(4);
    expect(locked.fortuneCappedAt4).toBe(true);

    const unlocked = optimizeStrangeExchange(146, {
      allowHighFortuneForAugmentStack: true,
    });
    expect(unlocked.trackRanks.fortune).toBe(8);
    expect(unlocked.spentPoints).toBe(146);
  });

  it("bloqueia Capstones (R8) enquanto total de pontos for < 30", () => {
    const under30 = optimizeStrangeExchange(29);
    expect(under30.capstonesLocked).toBe(true);
    expect(under30.selectedNodes.some((id) => id.endsWith("_8"))).toBe(false);

    const over30 = optimizeStrangeExchange(110);
    expect(over30.capstonesLocked).toBe(false);
    expect(over30.selectedNodes.some((id) => id.endsWith("_8"))).toBe(true);
  });

  it("calcula Cogs exatos pela fórmula sum(20 + 2p)", () => {
    // p = 0, 1, 2 -> 20 + 22 + 24 = 66
    expect(calculateCogsForPoints(0, 3)).toBe(66);
    // p = 3 -> 26
    expect(calculateCogsForPoints(3, 1)).toBe(26);
  });
});

describe("Assistente de Loja, Pool por Herói, Penalidade -50% e Inflação", () => {
  it("jamais recomenda Antiguidade fora de hero.allowed_antiques", () => {
    const largoRoute = getRoutesForHero("largo")[0];
    const forbidden = evaluateShopOffer({
      offer: { itemId: "ballista", name: "Ballista", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
    });
    expect(forbidden.allowedForHero).toBe(false);
    expect(forbidden.verdict).toBe("avoid");

    const allowedList = getAllowedAntiquesRanked("largo", largoRoute);
    expect(allowedList.some((a) => a.antique.id === "ballista")).toBe(false);
    expect(allowedList.some((a) => a.antique.id === "trickster_cloak")).toBe(true);
  });

  it("dispara alerta de penalidade -50% ao ignorar item-chave sem componente no inventário", () => {
    const largoRoute = getRoutesForHero("largo")[0];
    const withoutComp = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
      ownedInventoryItems: [],
    });
    expect(withoutComp.skipPenaltyWarning).toContain("-50%");

    const withComp = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
      ownedInventoryItems: ["item_void_stone"],
    });
    expect(withComp.skipPenaltyWarning).toBeNull();
  });

  it("calcula sobrepreço de Augments pré-encaixados e aplica disciplina de reroll", () => {
    expect(
      calculateAugmentPriceInflation(["common", "uncommon", "rare", "legendary", "eldritch"])
    ).toBe(250 + 500 + 800 + 1200 + 0);

    expect(getRerollAdvice(1, 2000, 500).allowReroll).toBe(false);
    expect(getRerollAdvice(2, 2000, 500).allowReroll).toBe(false);
    expect(getRerollAdvice(3, 600, 800).allowReroll).toBe(false);
    expect(getRerollAdvice(3, 1200, 800).allowReroll).toBe(true);
  });

  it("restringe must_buy quando item é inacessível ou quebra reserva de Vida Extra", () => {
    const largoRoute = getRoutesForHero("largo")[0];

    const affordableSafe = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
      currentGold: 6000,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(affordableSafe.affordable).toBe(true);
    expect(affordableSafe.breaksExtraLifeReserve).toBe(false);
    expect(affordableSafe.buyNowAllowed).toBe(true);
    expect(affordableSafe.holdReason).toBeNull();
    expect(affordableSafe.verdict).toBe("must_buy");

    const unaffordable = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
      currentGold: 1200,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(unaffordable.affordable).toBe(false);
    expect(unaffordable.buyNowAllowed).toBe(false);
    expect(unaffordable.holdReason).toContain("Não comprar agora");
    expect(unaffordable.verdict).not.toBe("must_buy");

    const breaksReserve = evaluateShopOffer({
      offer: { itemId: "spell_prism", name: "Spell Prism", basePrice: 4600 },
      heroId: "largo",
      route: largoRoute,
      currentGold: 5000,
      chapter: 3,
      extraLifeReserveGold: 800,
    });
    expect(breaksReserve.affordable).toBe(true);
    expect(breaksReserve.breaksExtraLifeReserve).toBe(true);
    expect(breaksReserve.buyNowAllowed).toBe(false);
    expect(breaksReserve.holdReason).toContain("Não comprar agora");
    expect(breaksReserve.holdReason).toContain("reserva de Vida Extra");
    expect(breaksReserve.verdict).not.toBe("must_buy");
  });
});

describe("Avaliador Eldritch, Validação de Item Extra Charge e Chefe Cogliacci", () => {
  it("classifica Eldritch conforme damage_profile da rota", () => {
    const magicEval = evaluateEldritchModifier("eldritch_minus_attack_damage", "magic");
    const physEval = evaluateEldritchModifier("eldritch_minus_attack_damage", "physical");
    expect(magicEval?.severity).toBe("acceptable");
    expect(physEval?.severity).toBe("dangerous");
  });

  it("alerta quando Item Extra Charge é associado a item passivo sem recarga", () => {
    const invalid = validateItemSupportAugment("item_extra_charge", "kaya_and_sange");
    expect(invalid.valid).toBe(false);
    expect(invalid.warning).toContain("NÃO funciona");

    const valid = validateItemSupportAugment("item_extra_charge", "euls_scepter");
    expect(valid.valid).toBe(true);

    const adj = validateItemSupportAugment("adjacent_amplifier", "trickster_cloak");
    expect(adj.positioningTip).toContain("ACIMA ou ABAIXO");
  });

  it("monta briefing tático do Cogliacci com Encore no Tier 4+ e portal Aghanim no Tier 6+", () => {
    const t4 = getBossTacticalBrief(4);
    expect(t4.encoreWarning).toContain("Encore");
    expect(t4.aghanimPortalNote).toBeNull();

    const t6 = getBossTacticalBrief(6);
    expect(t6.aghanimPortalNote).toContain("Aghanim");
  });
});
