import { describe, expect, it } from "vitest";
import {
  classifyEldritchAugment,
  evaluateEldritchModifier,
  evaluateEncoreLives,
} from "../eldritchAndBoss";

describe("Eldritch & Encore — reconciliação em 3 camadas", () => {
  it("L1: evaluateEldritchModifier continua retornando null para damageProfile unknown", () => {
    expect(evaluateEldritchModifier("reduced_armor", "unknown")).toBeNull();
  });

  it("L2/L3: classifica Eldritch misto vs. puro", () => {
    const mixed = classifyEldritchAugment(true);
    expect(mixed.kind).toBe("mixed");
    expect(mixed.recommendation).toBe("buy_if_useful");
    expect(mixed.layer).toBe("empírico");
    expect(mixed.message).toContain("[empírico]");

    const pure = classifyEldritchAugment(false);
    expect(pure.kind).toBe("pure");
    expect(pure.recommendation).toBe("avoid_or_workaround");
    expect(pure.workarounds.length).toBeGreaterThanOrEqual(1);
    expect(pure.wrPenaltyLabel).toContain("< 1%");
  });

  it("L2/L3: avalia vidas do time no Encore (<5 vidas em tier>=4 = alerta 90%+)", () => {
    const critical = evaluateEncoreLives(4, 4);
    expect(critical.encoreActive).toBe(true);
    expect(critical.encoreRisk).toBe("critical");
    expect(critical.encoreWarning).toContain("90%+");
    expect(critical.stageBossSurvivalHint).toContain("85%");

    const ok = evaluateEncoreLives(5, 4);
    expect(ok.encoreActive).toBe(true);
    expect(ok.encoreRisk).toBe("manageable");

    const lowTier = evaluateEncoreLives(2, 2);
    expect(lowTier.encoreActive).toBe(false);
    expect(lowTier.encoreRisk).toBe("not_applicable");
    expect(lowTier.stageBossSurvivalHint).toContain("< 3");

    expect(ok.deathTradeoffNotes.harlequinAndPuppetKing).toContain("Harlequin");
    expect(ok.deathTradeoffNotes.insanity).toContain("Insanity");
  });
});
