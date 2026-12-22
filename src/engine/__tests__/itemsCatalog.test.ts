import { describe, expect, it } from "vitest";
import itemsDbRaw from "@data/items.json";
import augmentsDbRaw from "@data/augments.json";
import { getCatalogItemById } from "@/engine/catalog";
import { getItemCost } from "@/engine/itemCosts";
import { getAntiqueById, getBaseItemById, normalizeItemId } from "@/engine/recipes";
import type { AugmentsDatabase, ItemsDatabase } from "@/types/data";

/**
 * Snapshot verificável dos campos conferidos em
 * https://mom.thewondercow.workers.dev/assets/catalog.json (ver: 20261220150815).
 * Mantido inline para funcionar sem dependência de path local em CI/tsc.
 */
const EXPECTED_ITEMS: Record<
  string,
  { gsi_name: string; cost: number; has_active_cooldown: boolean | null }
> = {
  kaya: { gsi_name: "item_kaya", cost: 2000, has_active_cooldown: null },
  shivas_guard: { gsi_name: "item_shivas_guard", cost: 4500, has_active_cooldown: true },
  vladmirs_offering: { gsi_name: "item_vladmir", cost: 2200, has_active_cooldown: false },
  octarine_core: { gsi_name: "item_octarine_core", cost: 5100, has_active_cooldown: null },
  daedalus: { gsi_name: "item_greater_crit", cost: 5200, has_active_cooldown: false },
  satanic: { gsi_name: "item_satanic", cost: 5050, has_active_cooldown: true },
  aghanims_scepter: { gsi_name: "item_ultimate_scepter", cost: 4200, has_active_cooldown: false },
  assault_cuirass: { gsi_name: "item_assault", cost: 5125, has_active_cooldown: false },
  phase_boots: { gsi_name: "item_phase_boots", cost: 1450, has_active_cooldown: true },
  butterfly: { gsi_name: "item_butterfly", cost: 5000, has_active_cooldown: null },
  mjollnir: { gsi_name: "item_mjollnir", cost: 5500, has_active_cooldown: true },
  desolator: { gsi_name: "item_desolator", cost: 3500, has_active_cooldown: false },
  monkey_king_bar: { gsi_name: "item_monkey_king_bar", cost: 5000, has_active_cooldown: false },
  sange_and_yasha: { gsi_name: "item_sange_and_yasha", cost: 4000, has_active_cooldown: null },
  skadi: { gsi_name: "item_skadi", cost: 5900, has_active_cooldown: false },
  heart_of_tarrasque: { gsi_name: "item_heart", cost: 5300, has_active_cooldown: null },
  kaya_and_sange: { gsi_name: "item_kaya_and_sange", cost: 4000, has_active_cooldown: null },
  yasha_and_kaya: { gsi_name: "item_yasha_and_kaya", cost: 4000, has_active_cooldown: null },
  stygian_desolator: { gsi_name: "item_dc_stygian_desolator", cost: 5700, has_active_cooldown: null },
  armlet: { gsi_name: "item_armlet", cost: 2500, has_active_cooldown: null },
  hurricane_pike: { gsi_name: "item_hurricane_pike", cost: 4550, has_active_cooldown: true },
  aghanims_shard: { gsi_name: "item_aghanims_shard", cost: 1400, has_active_cooldown: null },
  arcane_blink: { gsi_name: "item_arcane_blink", cost: 6800, has_active_cooldown: true },
  berserkers_sabatons: { gsi_name: "item_berserkers_sabatons", cost: 5950, has_active_cooldown: null },
  black_king_bar: { gsi_name: "item_black_king_bar", cost: 4050, has_active_cooldown: true },
  bloodstone: { gsi_name: "item_bloodstone", cost: 4700, has_active_cooldown: true },
  caduceus: { gsi_name: "item_caduceus", cost: 5400, has_active_cooldown: true },
  crellas_crozier: { gsi_name: "item_crellas_crozier", cost: 4800, has_active_cooldown: true },
  boots_of_bearing: { gsi_name: "item_dc_boots_of_bearing", cost: 4225, has_active_cooldown: true },
  guardian_greaves: { gsi_name: "item_guardian_greaves", cost: 4350, has_active_cooldown: true },
  gleipnir: { gsi_name: "item_gungir", cost: 4650, has_active_cooldown: true },
  harpoon: { gsi_name: "item_harpoon", cost: 4700, has_active_cooldown: true },
  hydras_breath: { gsi_name: "item_hydras_breath", cost: 5900, has_active_cooldown: null },
  manta_style: { gsi_name: "item_manta", cost: 4550, has_active_cooldown: true },
  moon_shard: { gsi_name: "item_moon_shard", cost: 4000, has_active_cooldown: null },
  overwhelming_blink: { gsi_name: "item_overwhelming_blink", cost: 6800, has_active_cooldown: true },
  ristuls_devotion: { gsi_name: "item_ristuls_devotion", cost: 3800, has_active_cooldown: null },
  starforge: { gsi_name: "item_starforge", cost: 6000, has_active_cooldown: true },
  swift_blink: { gsi_name: "item_swift_blink", cost: 6800, has_active_cooldown: true },
  wind_waker: { gsi_name: "item_wind_waker", cost: 6800, has_active_cooldown: true },
};

describe("Catálogo de itens reconciliado (items.json + itemCosts.ts)", () => {
  const itemsDb = itemsDbRaw as ItemsDatabase;
  const augmentsDb = augmentsDbRaw as AugmentsDatabase;

  it("contém 40 itens com gsi_name, cost e has_active_cooldown fiéis ao catalog.json", () => {
    expect(itemsDb.items).toHaveLength(40);

    for (const item of itemsDb.items) {
      const expected = EXPECTED_ITEMS[item.id];
      expect(expected, `Unexpected item id ${item.id}`).toBeDefined();
      expect(item.gsi_name).toBe(expected.gsi_name);
      expect(item.cost).toBe(expected.cost);
      expect(item.has_active_cooldown).toBe(expected.has_active_cooldown);
      expect(item.provenance.verification_status).toBe("verified_public_tracker");
      expect(item.provenance.evidence?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("getItemCost resolve custos em items.json, antiques.json e base_items (com normalização GSI)", () => {
    expect(getItemCost("kaya")).toBe(2000);
    expect(getItemCost("item_greater_crit")).toBe(5200);
    expect(getItemCost("item_vladmir")).toBe(2200);
    expect(getItemCost("item_dc_stygian_desolator")).toBe(5700);
    expect(getItemCost("item_heart")).toBe(5300);

    expect(getItemCost("spell_prism")).toBe(5400);
    expect(getItemCost("item_dc_spell_prism")).toBe(5400);

    expect(getItemCost("crystalys")).toBe(2000);
    expect(getItemCost("item_lesser_crit")).toBe(2000);
    expect(getItemCost("item_pers")).toBe(getBaseItemById("perseverance")?.cost ?? null);

    expect(getItemCost("item_nao_existe_xyz")).toBeNull();
    expect(getItemCost("")).toBeNull();
  });

  it("todos os itens de augments.json passive_or_no_cooldown_items resolvem nos catálogos", () => {
    expect(augmentsDb.passive_or_no_cooldown_items).toContain("yasha_and_kaya");
    expect(augmentsDb.passive_or_no_cooldown_items).not.toContain("kaya_and_yasha");

    for (const rawId of augmentsDb.passive_or_no_cooldown_items) {
      const id = normalizeItemId(rawId);
      const found =
        getCatalogItemById(id) !== undefined ||
        getAntiqueById(id) !== undefined ||
        getBaseItemById(id) !== undefined;
      expect(found, `passive_or_no_cooldown_items entry "${rawId}" not found in catalogs`).toBe(
        true
      );
    }
  });
});
