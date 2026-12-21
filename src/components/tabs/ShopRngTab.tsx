import { useState } from "react";
import {
  AlertOctagon,
  Camera,
  Flame,
  Percent,
  Search,
  ShieldAlert,
  Tag,
} from "lucide-react";
import {
  evaluateEldritchModifier,
  evaluateShopOffer,
  getAllEldritchModifiers,
  getAllowedAntiquesRanked,
  getHeroById,
  getRoutesForHero,
} from "@/engine";
import type { AugmentRarity } from "@/types/data";
import { useOverlayStore } from "@/store/useOverlayStore";

export function ShopRngTab() {
  const {
    manualHeroId,
    gsi,
    manualInventory,
    skippedItemIds,
    toggleSkippedItem,
    lastVisionScan,
    overrideVisionMatch,
  } = useOverlayStore();

  const [search, setSearch] = useState("");
  const [saleMode, setSaleMode] = useState(false);
  const [preSocketRarity, setPreSocketRarity] = useState<AugmentRarity | "none">("none");
  const [selectedEldritchId, setSelectedEldritchId] = useState(
    "eldritch_minus_attack_damage"
  );

  const hero = getHeroById(manualHeroId);
  const activeRoute = getRoutesForHero(manualHeroId)[0] ?? null;
  const effectiveInventory = gsi.connected ? gsi.inventory_items : manualInventory;

  const allowedRanked = getAllowedAntiquesRanked(manualHeroId, activeRoute).filter(
    (entry) =>
      search.trim().length === 0 ||
      entry.antique.name.toLowerCase().includes(search.toLowerCase())
  );

  const eldritchList = getAllEldritchModifiers();
  const eldritchEval = evaluateEldritchModifier(
    selectedEldritchId,
    activeRoute?.damage_profile ?? "magic"
  );

  return (
    <div className="space-y-2.5">
      {/* Resultado da Última Captura F8 (Visão Sob Demanda + Correção em 1 Clique) */}
      {lastVisionScan && (
        <section
          className={`rounded-lg border p-2 space-y-1.5 text-[10.5px] ${
            lastVisionScan.success
              ? "border-carnival-eldritch/50 bg-purple-950/35 text-purple-100"
              : "border-amber-500/40 bg-amber-950/30 text-amber-200"
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span className="flex items-center gap-1 text-carnival-gold">
              <Camera className="h-3.5 w-3.5" />
              Leitura F8 ({lastVisionScan.templates_loaded} templates)
            </span>
            {lastVisionScan.ocr_shop?.sale_detected && (
              <span className="rounded bg-carnival-gold px-1.5 py-0.5 text-[9px] font-bold text-carnival-bg">
                SALE OCR
              </span>
            )}
          </div>
          <p className="text-[10px] opacity-90">{lastVisionScan.message}</p>

          {lastVisionScan.matches.length > 0 && (
            <div className="space-y-1">
              {lastVisionScan.matches.map((m, idx) => (
                <div
                  key={`${m.category}-${m.id}-${idx}`}
                  className="flex items-center justify-between gap-1 rounded bg-carnival-bg/80 px-1.5 py-1 text-[10px]"
                >
                  <div>
                    <span className="font-semibold text-carnival-text">
                      {m.id.replace(/_/g, " ")}
                    </span>
                    <span className="ml-1.5 font-mono text-[9.5px] text-carnival-muted">
                      ({Math.round(m.confidence * 100)}%)
                    </span>
                  </div>
                  {m.needs_confirmation && (
                    <select
                      aria-label="Corrigir detecção de baixa confiança"
                      defaultValue={m.id}
                      onChange={(e) => overrideVisionMatch(idx, e.target.value)}
                      className="rounded border border-amber-500/50 bg-carnival-panel px-1 py-0.5 text-[9.5px] text-amber-200"
                    >
                      <option value={m.id}>Corrigir 1 clique...</option>
                      {allowedRanked.map(({ antique }) => (
                        <option key={antique.id} value={antique.id}>
                          {antique.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Busca + Simulador de Promoção / Inflação de Augment */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center gap-1.5 rounded border border-carnival-border bg-carnival-bg px-2 py-1">
          <Search className="h-3.5 w-3.5 text-carnival-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Filtrar Antiguidades permitidas (${hero?.name ?? ""})...`}
            className="w-full bg-transparent text-[11px] text-carnival-text placeholder:text-carnival-muted/60 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => setSaleMode((v) => !v)}
            className={`flex items-center gap-1 rounded border px-2 py-1 font-semibold ${
              saleMode
                ? "border-carnival-gold bg-carnival-gold/20 text-carnival-gold"
                : "border-carnival-border bg-carnival-bg text-carnival-muted"
            }`}
          >
            <Tag className="h-3 w-3" />
            SALE ativa
          </button>

          <div className="flex items-center gap-1">
            <span className="text-carnival-muted">Augment na loja:</span>
            <select
              value={preSocketRarity}
              onChange={(e) =>
                setPreSocketRarity(e.target.value as AugmentRarity | "none")
              }
              className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-1 text-[10px] text-carnival-text"
            >
              <option value="none">Nenhum (+0g)</option>
              <option value="common">Comum (+250g)</option>
              <option value="uncommon">Incomum (+500g)</option>
              <option value="rare">Raro (+800g)</option>
              <option value="legendary">Lendário (+1.200g)</option>
              <option value="eldritch">Eldritch (+0g)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Pool Permitido Ordenado por Sockets/Ouro + Rastreador -50% */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5 text-[10.5px]">
          <span className="font-semibold text-carnival-gold">
            Pool Permitido ({allowedRanked.length}) • Sockets / 1k Ouro
          </span>
          <span className="text-carnival-muted">
            Ignorados (-50%): {skippedItemIds.length}
          </span>
        </div>

        <div className="max-h-[250px] space-y-1.5 overflow-y-auto pr-0.5">
          {allowedRanked.map(({ antique, slotsPer1000Gold, matchesRoute }) => {
            const evalRes = evaluateShopOffer({
              offer: {
                itemId: antique.id,
                name: antique.name,
                basePrice: antique.total_cost,
                onSale: saleMode,
                preSocketedRarities:
                  preSocketRarity === "none" ? [] : [preSocketRarity],
              },
              heroId: manualHeroId,
              route: activeRoute,
              ownedInventoryItems: effectiveInventory,
              skippedItemIds,
            });
            const isSkipped = skippedItemIds.includes(antique.id);

            return (
              <div
                key={antique.id}
                className={`rounded-lg border p-2 text-[11px] ${
                  isSkipped
                    ? "border-rose-500/40 bg-rose-950/25 opacity-80"
                    : matchesRoute
                    ? "border-carnival-gold/50 bg-carnival-card/90"
                    : "border-carnival-border bg-carnival-panel/80"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="font-semibold text-carnival-text">
                    {antique.name}
                    {matchesRoute && (
                      <span className="ml-1.5 rounded bg-carnival-gold/20 px-1 py-0.5 text-[9px] text-carnival-gold">
                        ROTA
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSkippedItem(antique.id)}
                    className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                      isSkipped
                        ? "bg-rose-600 text-white"
                        : "bg-carnival-bg text-carnival-muted hover:text-rose-300"
                    }`}
                  >
                    <Percent className="h-2.5 w-2.5" />
                    {isSkipped ? "-50% ATIVO" : "Passar"}
                  </button>
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px] text-carnival-muted">
                  <span>
                    <strong className="text-purple-300">{antique.augment_slots} sockets</strong>{" "}
                    ({slotsPer1000Gold}/1k)
                  </span>
                  <span className="font-mono text-carnival-gold">
                    {antique.total_cost + evalRes.inflatedByGold}g
                    {evalRes.inflatedByGold > 0 ? ` (+${evalRes.inflatedByGold}g)` : ""}
                  </span>
                </div>

                {evalRes.skipPenaltyWarning && (
                  <div className="mt-1 flex items-start gap-1 rounded bg-rose-950/60 p-1 text-[9.5px] text-rose-200">
                    <AlertOctagon className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                    <span>{evalRes.skipPenaltyWarning}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Avaliador Rápido de Eldritch */}
      <section className="rounded-lg border border-carnival-eldritch/40 bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 font-semibold text-purple-200">
            <Flame className="h-3.5 w-3.5 text-carnival-eldritch" />
            Avaliador Eldritch ({(activeRoute?.damage_profile ?? "magic").toUpperCase()})
          </span>
          <select
            value={selectedEldritchId}
            onChange={(e) => setSelectedEldritchId(e.target.value)}
            className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[10px] text-carnival-text"
          >
            {eldritchList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        {eldritchEval && (
          <div
            className={`rounded border p-1.5 text-[10.5px] ${
              eldritchEval.severity === "acceptable"
                ? "border-emerald-500/40 bg-emerald-950/35 text-emerald-200"
                : eldritchEval.severity === "neutral"
                ? "border-amber-500/40 bg-amber-950/35 text-amber-200"
                : "border-rose-500/50 bg-rose-950/45 text-rose-200"
            }`}
          >
            <div className="flex items-center gap-1 font-bold uppercase">
              <ShieldAlert className="h-3 w-3" />
              {eldritchEval.severity === "acceptable"
                ? "Aceitável"
                : eldritchEval.severity === "neutral"
                ? "Neutro"
                : "Perigoso"}
            </div>
            <p className="mt-0.5">{eldritchEval.recommendation}</p>
            <p className="mt-1 text-[9.5px] opacity-85">{eldritchEval.cleanserHint}</p>
          </div>
        )}
      </section>
    </div>
  );
}
