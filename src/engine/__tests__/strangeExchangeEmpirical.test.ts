import { describe, expect, it } from "vitest";
import {
  calculateCogsForPoints,
  optimizeStrangeExchange,
} from "../strangeExchange";

describe("Strange Exchange — reconciliação empírica (3 camadas)", () => {
  it("L1: mantém fórmula de Cogs 20 + 2p (27 -> 28 = 74)", () => {
    expect(calculateCogsForPoints(27, 1)).toBe(74);
    expect(calculateCogsForPoints(0, 3)).toBe(20 + 22 + 24);
  });

  it("L2/L3: segue a ordem empírica nos primeiros 24 pts sem tocar Survival, Fortune 5-8 ou Shop 5+", () => {
    const res = optimizeStrangeExchange(24);
    expect(res.spentPoints).toBe(24);
    expect(res.trackRanks.power).toBe(7);
    expect(res.trackRanks.shop).toBe(4);
    expect(res.trackRanks.resources).toBe(2);
    expect(res.trackRanks.survival).toBe(0);
    expect(res.trackRanks.fortune).toBeLessThanOrEqual(4);
    expect(res.trackRanks.spells).toBeLessThanOrEqual(4);

    // Ordem exata inicial: Power 1-3 -> Shop 1-4 -> Power 4-7 -> Resources 1-2
    expect(res.selectedNodes.slice(0, 3)).toEqual([
      "power_1",
      "power_2",
      "power_3",
    ]);
    expect(res.selectedNodes.slice(3, 7)).toEqual([
      "shop_1",
      "shop_2",
      "shop_3",
      "shop_4",
    ]);
    expect(res.selectedNodes.slice(7, 11)).toEqual([
      "power_4",
      "power_5",
      "power_6",
      "power_7",
    ]);
    expect(res.selectedNodes.slice(11, 13)).toEqual([
      "resources_1",
      "resources_2",
    ]);

    // Intercalado Fortune / Spells
    expect(res.selectedNodes.slice(13)).toEqual([
      "fortune_1",
      "spells_1",
      "fortune_2",
      "spells_2",
    ]);

    // Nenhum passo deve usar nós proibidos
    for (const id of res.selectedNodes) {
      expect(id).not.toMatch(/^survival_/);
      expect(id).not.toMatch(/^shop_[5-8]/);
      expect(id).not.toMatch(/^fortune_[5-8]/);
    }

    // Cada passo inclui rótulos de camada
    for (const step of res.steps) {
      expect(step.reason).toContain("[regra]");
      expect(step.reason).toContain(`[${step.layer}]`);
    }
  });

  it("L1: trava Capstones (R8) abaixo de 30 pontos totais", () => {
    const res = optimizeStrangeExchange(29);
    expect(res.capstonesLocked).toBe(true);
    expect(res.selectedNodes.some((id) => id.endsWith("_8"))).toBe(false);
  });

  it("L3: além do núcleo empírico, deixa sobra sem gastar por padrão e suporta fallback opcional", () => {
    const coreOnly = optimizeStrangeExchange(40);
    expect(coreOnly.spentPoints).toBe(coreOnly.empiricalCorePoints);
    expect(coreOnly.remainingPoints).toBe(40 - coreOnly.empiricalCorePoints);
    expect(coreOnly.fallbackSpentPoints).toBe(0);
    expect(coreOnly.trackRanks.fortune).toBe(4);
    expect(coreOnly.trackRanks.shop).toBe(4);
    expect(coreOnly.trackRanks.survival).toBe(0);

    const withAttack = optimizeStrangeExchange(40, { beyondFallback: "attack" });
    expect(withAttack.fallbackSpentPoints).toBeGreaterThan(0);
    expect(withAttack.trackRanks.attack).toBeGreaterThan(0);

    const withResources = optimizeStrangeExchange(40, {
      beyondFallback: "resources",
    });
    expect(withResources.fallbackSpentPoints).toBeGreaterThan(0);
    expect(withResources.trackRanks.resources).toBeGreaterThan(2);
  });

  it("L3: libera Fortune > 4 apenas com allowHighFortuneForAugmentStack", () => {
    const res = optimizeStrangeExchange(50, {
      allowHighFortuneForAugmentStack: true,
    });
    expect(res.fortuneCappedAt4).toBe(false);
    expect(res.trackRanks.fortune).toBeGreaterThan(4);
  });
});
