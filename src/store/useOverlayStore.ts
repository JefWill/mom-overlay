import { create } from "zustand";
import {
  DEFAULT_APP_CONFIG,
  EMPTY_GSI_SNAPSHOT,
  type AppConfig,
  type GsiSnapshot,
  type OverlayWindowState,
} from "@/types/gsi";
import type { VisionScanResult } from "@/types/vision";
import { getHeroByGsiName, getRoutesForHero } from "@/engine";

export type ActiveTab = "advisor" | "shop" | "exchange" | "boss" | "settings";

export interface RoiBox {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_ROIS: RoiBox[] = [
  { id: "souvenir_draft", label: "Draft de Souvenirs (3 cartas)", x: 0.18, y: 0.22, width: 0.64, height: 0.44 },
  { id: "shop_shelf", label: "Vitrine da Loja (Itens & Sales)", x: 0.14, y: 0.18, width: 0.72, height: 0.56 },
  { id: "eldritch_panel", label: "Modificadores Eldritch / Dificuldade", x: 0.68, y: 0.08, width: 0.28, height: 0.26 },
];

export interface OverlayStoreState {
  activeTab: ActiveTab;
  windowState: OverlayWindowState;
  config: AppConfig;
  gsi: GsiSnapshot;

  // Fallback Manual (100% funcional no Dia 1)
  manualHeroId: string;
  difficultyTier: number;
  insanityWins: number;
  chapter: 1 | 2 | 3;
  activeSouvenir: string;
  manualGold: number;
  manualInventory: string[];
  skippedItemIds: string[];
  zeroLifeDeaths: number;

  // Strange Exchange
  strangeExchangePoints: number;
  allowHighFortune: boolean;
  exchangePreferredStyle: "balanced" | "magic" | "physical";
  customExchangeRanks: Record<string, number> | null;

  // Mystery Shuffle 4x6 (24 células)
  shuffleCells: Array<{ symbol: string | null; matched: boolean }>;
  selectedShuffleSymbol: string;

  // Visão Computacional F8 + ROIs normalizadas
  rois: RoiBox[];
  lastVisionScan: VisionScanResult | null;

  // Actions
  setActiveTab: (tab: ActiveTab) => void;
  setWindowState: (state: OverlayWindowState) => void;
  setConfig: (config: AppConfig) => void;
  setGsi: (snapshot: GsiSnapshot) => void;
  setManualHeroId: (heroId: string) => void;
  setDifficultyTier: (tier: number) => void;
  setInsanityWins: (wins: number) => void;
  setChapter: (chapter: 1 | 2 | 3) => void;
  setActiveSouvenir: (souvenir: string) => void;
  setManualGold: (gold: number) => void;
  toggleManualInventoryItem: (itemId: string) => void;
  toggleSkippedItem: (itemId: string) => void;
  setZeroLifeDeaths: (deaths: number) => void;
  setStrangeExchangePoints: (pts: number) => void;
  setAllowHighFortune: (allow: boolean) => void;
  setExchangePreferredStyle: (style: "balanced" | "magic" | "physical") => void;
  setCustomExchangeRanks: (ranks: Record<string, number> | null) => void;
  setSelectedShuffleSymbol: (symbol: string) => void;
  clickShuffleCell: (index: number) => void;
  toggleShuffleMatch: (index: number) => void;
  resetShuffleBoard: () => void;
  setRois: (rois: RoiBox[]) => void;
  updateRoi: (id: string, patch: Partial<Omit<RoiBox, "id" | "label">>) => void;
  resetRois: () => void;
  setLastVisionScan: (scan: VisionScanResult | null) => void;
  overrideVisionMatch: (matchIndex: number, correctedId: string) => void;
}

const createEmptyShuffle = () =>
  Array.from({ length: 24 }, () => ({ symbol: null as string | null, matched: false }));

export const useOverlayStore = create<OverlayStoreState>((set) => ({
  activeTab: "advisor",
  windowState: { click_through: false, visible: true },
  config: DEFAULT_APP_CONFIG,
  gsi: EMPTY_GSI_SNAPSHOT,

  manualHeroId: "largo",
  difficultyTier: 4,
  insanityWins: 0,
  chapter: 1,
  activeSouvenir: "Feast & Grow",
  manualGold: 850,
  manualInventory: [],
  skippedItemIds: [],
  zeroLifeDeaths: 0,

  strangeExchangePoints: 18,
  allowHighFortune: false,
  exchangePreferredStyle: "balanced",
  customExchangeRanks: null,

  shuffleCells: createEmptyShuffle(),
  selectedShuffleSymbol: "A",

  rois: DEFAULT_ROIS,
  lastVisionScan: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setWindowState: (windowState) => set({ windowState }),
  setConfig: (config) => set({ config }),
  setGsi: (gsi) =>
    set((state) => {
      const detectedHero = getHeroByGsiName(gsi.hero_gsi_name);
      if (detectedHero && detectedHero.id !== state.manualHeroId) {
        const route = getRoutesForHero(detectedHero.id)[0];
        return {
          gsi,
          manualHeroId: detectedHero.id,
          activeSouvenir:
            route?.starting_souvenir ?? detectedHero.exclusive_souvenirs[0] ?? "",
        };
      }
      return { gsi };
    }),

  setManualHeroId: (manualHeroId) =>
    set(() => {
      const route = getRoutesForHero(manualHeroId)[0];
      return {
        manualHeroId,
        activeSouvenir: route?.starting_souvenir ?? "",
      };
    }),
  setDifficultyTier: (difficultyTier) =>
    set({ difficultyTier: Math.max(1, Math.min(12, difficultyTier)) }),
  setInsanityWins: (insanityWins) => set({ insanityWins: Math.max(0, insanityWins) }),
  setChapter: (chapter) => set({ chapter }),
  setActiveSouvenir: (activeSouvenir) => set({ activeSouvenir }),
  setManualGold: (manualGold) => set({ manualGold: Math.max(0, manualGold) }),
  toggleManualInventoryItem: (itemId) =>
    set((state) => {
      const exists = state.manualInventory.includes(itemId);
      return {
        manualInventory: exists
          ? state.manualInventory.filter((i) => i !== itemId)
          : [...state.manualInventory, itemId],
      };
    }),
  toggleSkippedItem: (itemId) =>
    set((state) => {
      const exists = state.skippedItemIds.includes(itemId);
      return {
        skippedItemIds: exists
          ? state.skippedItemIds.filter((i) => i !== itemId)
          : [...state.skippedItemIds, itemId],
      };
    }),
  setZeroLifeDeaths: (zeroLifeDeaths) =>
    set({ zeroLifeDeaths: Math.max(0, Math.min(5, zeroLifeDeaths)) }),

  setStrangeExchangePoints: (strangeExchangePoints) =>
    set({
      strangeExchangePoints: Math.max(0, Math.min(146, strangeExchangePoints)),
      customExchangeRanks: null,
    }),
  setAllowHighFortune: (allowHighFortune) =>
    set({ allowHighFortune, customExchangeRanks: null }),
  setExchangePreferredStyle: (exchangePreferredStyle) =>
    set({ exchangePreferredStyle, customExchangeRanks: null }),
  setCustomExchangeRanks: (customExchangeRanks) => set({ customExchangeRanks }),

  setSelectedShuffleSymbol: (selectedShuffleSymbol) => set({ selectedShuffleSymbol }),
  clickShuffleCell: (index) =>
    set((state) => {
      const next = [...state.shuffleCells];
      const cell = next[index];
      if (!cell) return state;
      next[index] = {
        ...cell,
        symbol: cell.symbol === state.selectedShuffleSymbol ? null : state.selectedShuffleSymbol,
      };
      return { shuffleCells: next };
    }),
  toggleShuffleMatch: (index) =>
    set((state) => {
      const next = [...state.shuffleCells];
      const cell = next[index];
      if (!cell) return state;
      next[index] = { ...cell, matched: !cell.matched };
      return { shuffleCells: next };
    }),
  resetShuffleBoard: () => set({ shuffleCells: createEmptyShuffle() }),

  setRois: (rois) => set({ rois }),
  updateRoi: (id, patch) =>
    set((state) => ({
      rois: state.rois.map((roi) => (roi.id === id ? { ...roi, ...patch } : roi)),
    })),
  resetRois: () => set({ rois: DEFAULT_ROIS }),

  setLastVisionScan: (lastVisionScan) => set({ lastVisionScan }),
  overrideVisionMatch: (matchIndex, correctedId) =>
    set((state) => {
      if (!state.lastVisionScan) return state;
      const nextMatches = state.lastVisionScan.matches.map((m, i) =>
        i === matchIndex
          ? { ...m, id: correctedId, confidence: 1.0, needs_confirmation: false }
          : m
      );
      return {
        lastVisionScan: { ...state.lastVisionScan, matches: nextMatches },
      };
    }),
}));
