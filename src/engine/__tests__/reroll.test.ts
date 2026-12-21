import { describe, expect, it } from "vitest";
import {
  getPinAdvice,
  getRerollBasePrice,
  REROLL_USAGE_INCREMENT_GOLD,
} from "../reroll";
import { getRerollAdvice } from "../shopAdvisor";

describe("Reroll & Pin — reconciliação em 3 camadas", () => {
  it("L1: calcula preço-base 50g no ato 1 e +75g por ato seguinte; incremento por uso é null", () => {
    expect(getRerollBasePrice(1)).toBe(50);
    expect(getRerollBasePrice(2)).toBe(125);
    expect(getRerollBasePrice(3)).toBe(200);
    expect(getRerollBasePrice(0)).toBeNull();
    expect(getRerollBasePrice(-1)).toBeNull();
    expect(REROLL_USAGE_INCREMENT_GOLD).toBeNull();
  });

  it("L2/L3: desencoraja pin por padrão citando 1/3 dos slots e +0,2 p.p.", () => {
    const advice = getPinAdvice();
    expect(advice.shouldPin).toBe(false);
    expect(advice.legendarySlotLossFraction).toBeCloseTo(1 / 3);
    expect(advice.progressiveLegendaryStepPp).toBe(0.2);
    expect(advice.reason).toContain("1/3");
    expect(advice.reason).toContain("0,2 p.p.");
    expect(advice.reason).toContain("[empírico]");
  });

  it("L3: permite pin apenas em desconto pesado ou raridade alta inacessível", () => {
    expect(getPinAdvice({ heavyDiscount: true }).shouldPin).toBe(true);
    expect(
      getPinAdvice({ highRarityNeeded: true, canAffordNow: false }).shouldPin
    ).toBe(true);
    expect(
      getPinAdvice({ highRarityNeeded: true, canAffordNow: true }).shouldPin
    ).toBe(false);
  });

  it("mantém getRerollAdvice retrocompatível com estimatedBasePrice", () => {
    const ch1 = getRerollAdvice(1, 300, 500);
    expect(ch1.allowReroll).toBe(false);
    expect(ch1.estimatedBasePrice).toBe(50);
    expect(ch1.message).toContain("Capítulo 3");

    const ch3Low = getRerollAdvice(3, 400, 500);
    expect(ch3Low.allowReroll).toBe(false);
    expect(ch3Low.estimatedBasePrice).toBe(200);

    const ch3Ok = getRerollAdvice(3, 800, 500);
    expect(ch3Ok.allowReroll).toBe(true);
    expect(ch3Ok.estimatedBasePrice).toBe(200);
  });
});
