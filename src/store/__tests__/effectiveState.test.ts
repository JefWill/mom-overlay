import { beforeEach, describe, expect, it } from "vitest";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";
import { EMPTY_GSI_SNAPSHOT, type GsiSnapshot } from "@/types/gsi";

function makeFreshGsi(overrides: Partial<GsiSnapshot> = {}): GsiSnapshot {
  return {
    ...EMPTY_GSI_SNAPSHOT,
    connected: true,
    stale: false,
    last_received_iso: "2026-12-20T21:00:00Z",
    hero_gsi_name: "npc_dota_hero_kunkka",
    gold: 1850,
    inventory_items: ["item_void_stone"],
    ...overrides,
  };
}

describe("Estado Efetivo Manual × GSI", () => {
  beforeEach(() => {
    useOverlayStore.setState({
      gsi: EMPTY_GSI_SNAPSHOT,
      manualHeroId: "kunkka",
      manualHeroOverride: null,
      manualGold: 600,
      manualInventory: ["item_cloak"],
      lastVisionScan: null,
    });
  });

  it("ignora gsi_name desconhecido/nulo sem quebrar o fallback manual", () => {
    useOverlayStore.getState().setGsi(makeFreshGsi({ hero_gsi_name: "npc_dota_hero_unknown_event" }));
    const eff = selectEffectiveState(useOverlayStore.getState());
    expect(eff.detectedHeroId).toBeNull();
    expect(eff.effectiveHeroId).toBe("kunkka");
    expect(eff.heroSource).toBe("manual_fallback");
  });

  it("usa GSI fresca quando não há override manual de herói", () => {
    useOverlayStore.getState().setGsi(makeFreshGsi());
    const eff = selectEffectiveState(useOverlayStore.getState());

    expect(eff.gsiStatus).toBe("fresh");
    expect(eff.effectiveHeroId).toBe("kunkka");
    expect(eff.heroSource).toBe("gsi");
    expect(eff.effectiveGold).toBe(1850);
    expect(eff.goldSource).toBe("gsi");
    expect(eff.effectiveInventory).toEqual(["item_void_stone"]);
    expect(eff.inventorySource).toBe("gsi");
  });

  it("não desfaz override manual de herói ao receber novo snapshot GSI", () => {
    const store = useOverlayStore.getState();
    store.setGsi(makeFreshGsi({ hero_gsi_name: "npc_dota_hero_kunkka" }));
    store.setManualHeroId("sniper");

    // Novo pacote GSI chega com Kunkka
    store.setGsi(makeFreshGsi({ hero_gsi_name: "npc_dota_hero_kunkka", gold: 2100 }));
    const eff = selectEffectiveState(useOverlayStore.getState());

    expect(eff.effectiveHeroId).toBe("sniper");
    expect(eff.heroSource).toBe("manual_override");
    expect(eff.detectedHeroId).toBe("kunkka");
    expect(eff.effectiveGold).toBe(2100);
    expect(eff.goldSource).toBe("gsi");

    // Limpar override volta imediatamente para a GSI
    store.clearManualHeroOverride();
    const restored = selectEffectiveState(useOverlayStore.getState());
    expect(restored.effectiveHeroId).toBe("kunkka");
    expect(restored.heroSource).toBe("gsi");
  });

  it("faz fallback para estado manual quando GSI expira (stale: true)", () => {
    const store = useOverlayStore.getState();
    store.setGsi(
      makeFreshGsi({
        connected: false,
        stale: true,
        disconnected_reason: "timeout",
        gold: 9999,
      })
    );

    const eff = selectEffectiveState(useOverlayStore.getState());
    expect(eff.gsiStatus).toBe("stale");
    expect(eff.gsiFresh).toBe(false);
    expect(eff.effectiveGold).toBe(600);
    expect(eff.goldSource).toBe("manual_fallback");
    expect(eff.effectiveInventory).toEqual(["item_cloak"]);
    expect(eff.inventorySource).toBe("manual_fallback");
  });

  it("descarta resultado de visão com scan_seq menor que o atual", () => {
    const store = useOverlayStore.getState();
    const base = {
      success: true,
      timestamp_iso: "t",
      message: "ok",
      templates_loaded: 0,
      templates_by_category: { souvenirs: 0, antiques: 0, items: 0 },
      templates_source: "dev_fallback",
      matches: [],
      offers: [],
      ocr_shop: null,
      ocr_eldritch: null,
    };

    store.setLastVisionScan({ ...base, scan_seq: 5, message: "scan 5" });
    store.setLastVisionScan({ ...base, scan_seq: 3, message: "scan 3 antigo" });

    expect(useOverlayStore.getState().lastVisionScan?.scan_seq).toBe(5);
    expect(useOverlayStore.getState().lastVisionScan?.message).toBe("scan 5");
  });
});
