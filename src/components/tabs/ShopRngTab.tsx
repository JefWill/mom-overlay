import { useMemo, useState } from "react";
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
  expandAntiqueRecipe,
  getAllEldritchModifiers,
  getAllowedAntiquesRanked,
  getAntiqueById,
  getBaseItemById,
  getBuildForSouvenir,
  getDifficultyProfile,
  getHeroById,
  isHeroAntiquePoolVerified,
  normalizeItemId,
} from "@/engine";
import type { AugmentRarity, DamageProfile } from "@/types/data";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";
import { GameIcon } from "@/components/GameIcon";

interface UsefulComponent {
  id: string;
  name: string;
  cost: number;
  feeds: string[];
  isRouteFeed: boolean;
}

export function ShopRngTab() {
  const {
    manualHeroId,
    manualHeroOverride,
    manualGold,
    difficultyTier,
    chapter,
    activeSouvenir,
    gsi,
    manualInventory,
    toggleManualInventoryItem,
    skippedItemIds,
    toggleSkippedItem,
    lastVisionScan,
    overrideVisionMatch,
  } = useOverlayStore();

  const [search, setSearch] = useState("");
  const [saleMode, setSaleMode] = useState(false);
  const [preSocketRarity, setPreSocketRarity] = useState<AugmentRarity | "none">("none");
  const [selectedAntiqueId, setSelectedAntiqueId] = useState<string | null>(null);
  const [selectedEldritchId, setSelectedEldritchId] = useState(
    "eldritch_minus_attack_damage"
  );
  const [manualDamageProfile, setManualDamageProfile] = useState<
    Exclude<DamageProfile, "unknown">
  >("magic");

  const effective = selectEffectiveState({
    gsi,
    manualHeroId,
    manualHeroOverride,
    manualGold,
    manualInventory,
  });

  const hero = getHeroById(effective.effectiveHeroId);
  const poolVerified = isHeroAntiquePoolVerified(hero);
  const resolvedBuild = getBuildForSouvenir(effective.effectiveHeroId, activeSouvenir);
  const activeRoute = useMemo(() => {
    if (!resolvedBuild.route) return null;
    if (!resolvedBuild.isSouvenirSpecific) return resolvedBuild.route;
    return {
      ...resolvedBuild.route,
      core_item_ids_verified: resolvedBuild.coreItemIds,
    };
  }, [resolvedBuild.coreItemIds, resolvedBuild.isSouvenirSpecific, resolvedBuild.route]);
  const effectiveInventory = effective.effectiveInventory;
  const ownedSet = useMemo(
    () => new Set(effectiveInventory.map(normalizeItemId)),
    [effectiveInventory]
  );
  const diff = getDifficultyProfile(difficultyTier);

  const allowedRanked = getAllowedAntiquesRanked(effective.effectiveHeroId, activeRoute).filter(
    (entry) =>
      search.trim().length === 0 ||
      entry.antique.name.toLowerCase().includes(search.toLowerCase())
  );

  // Componentes compráveis agora sem quebrar a reserva de Vida Extra
  const usefulComponentsNow = useMemo<UsefulComponent[]>(() => {
    if (!poolVerified) return [];
    const safeBudget = effective.effectiveGold - diff.extraLifeGold;
    if (safeBudget <= 0) return [];

    const byId = new Map<string, UsefulComponent>();
    for (const entry of allowedRanked) {
      const comps = entry.antique.components ?? [];
      for (const compId of comps) {
        const norm = normalizeItemId(compId);
        if (ownedSet.has(norm)) continue;
        const base = getBaseItemById(norm);
        const subAnt = getAntiqueById(norm);
        const cost = base?.cost ?? subAnt?.total_cost ?? null;
        if (cost === null || cost > safeBudget) continue;
        const name = base?.name ?? subAnt?.name ?? norm.replace(/_/g, " ");
        const existing = byId.get(norm);
        if (existing) {
          if (!existing.feeds.includes(entry.antique.name)) {
            existing.feeds.push(entry.antique.name);
          }
          if (entry.matchesRoute) existing.isRouteFeed = true;
        } else {
          byId.set(norm, {
            id: norm,
            name,
            cost,
            feeds: [entry.antique.name],
            isRouteFeed: entry.matchesRoute,
          });
        }
      }
    }

    return Array.from(byId.values())
      .sort((a, b) => {
        if (a.isRouteFeed !== b.isRouteFeed) return a.isRouteFeed ? -1 : 1;
        if (b.feeds.length !== a.feeds.length) return b.feeds.length - a.feeds.length;
        return a.cost - b.cost;
      })
      .slice(0, 8);
  }, [allowedRanked, diff.extraLifeGold, effective.effectiveGold, ownedSet, poolVerified]);

  const activeEntry =
    allowedRanked.find((e) => e.antique.id === selectedAntiqueId) ??
    allowedRanked.find((e) => e.matchesRoute) ??
    allowedRanked[0] ??
    null;

  const activeEval = activeEntry
    ? evaluateShopOffer({
        offer: {
          itemId: activeEntry.antique.id,
          name: activeEntry.antique.name,
          basePrice: activeEntry.antique.total_cost ?? 0,
          onSale: saleMode,
          preSocketedRarities: preSocketRarity === "none" ? [] : [preSocketRarity],
        },
        heroId: effective.effectiveHeroId,
        route: activeRoute,
        ownedInventoryItems: effectiveInventory,
        skippedItemIds,
        currentGold: effective.effectiveGold,
        chapter,
        extraLifeReserveGold: diff.extraLifeGold,
      })
    : null;

  const activeExpanded = activeEntry
    ? expandAntiqueRecipe(activeEntry.antique.id, effectiveInventory)
    : null;

  const routeProfileKnown =
    activeRoute !== null && activeRoute.damage_profile !== "unknown";
  const effectiveDamageProfile: Exclude<DamageProfile, "unknown"> =
    routeProfileKnown && activeRoute.damage_profile !== "unknown"
      ? activeRoute.damage_profile
      : manualDamageProfile;

  const eldritchList = getAllEldritchModifiers();
  const eldritchEval = evaluateEldritchModifier(
    selectedEldritchId,
    effectiveDamageProfile
  );

  const hasVisionOffers =
    lastVisionScan !== null &&
    (lastVisionScan.offers.length > 0 || Boolean(lastVisionScan.ocr_shop?.sale_detected));

  return (
    <div className="space-y-2">
      {/* Resultado compacto de visão F8 apenas quando houver detecção real */}
      {hasVisionOffers && lastVisionScan && (
        <section className="rounded-lg border border-carnival-eldritch/50 bg-purple-950/35 px-2 py-1.5 text-[10px] space-y-1">
          <div className="flex items-center justify-between font-semibold text-carnival-gold">
            <span className="flex items-center gap-1">
              <Camera className="h-3 w-3" />
              Detecções F8 ({lastVisionScan.offers.length})
            </span>
            {lastVisionScan.ocr_shop?.sale_detected && (
              <span className="rounded bg-carnival-gold px-1 py-0.5 text-[8.5px] font-bold text-carnival-bg">
                SALE
              </span>
            )}
          </div>
          {lastVisionScan.offers.map((offer, idx) => (
            <div
              key={`${offer.roi_id}-${offer.best_match_id ?? "none"}-${idx}`}
              className="flex items-center justify-between gap-1 rounded bg-carnival-bg/80 px-1.5 py-0.5"
            >
              <span className="truncate">
                {(offer.best_match_id ?? "não identificado").replace(/_/g, " ")}
                {offer.confidence != null ? ` (${Math.round(offer.confidence * 100)}%)` : ""}
              </span>
              {offer.needs_confirmation && offer.best_match_id && (
                <select
                  aria-label="Corrigir detecção de baixa confiança"
                  defaultValue={offer.best_match_id}
                  onChange={(e) => overrideVisionMatch(idx, e.target.value)}
                  className="rounded border border-amber-500/50 bg-carnival-panel px-1 py-0.5 text-[9px] text-amber-200"
                >
                  <option value={offer.best_match_id}>Corrigir...</option>
                  {allowedRanked.map(({ antique }) => (
                    <option key={antique.id} value={antique.id}>
                      {antique.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Componentes Úteis Agora (sem quebrar reserva de Vida Extra) */}
      {poolVerified && (
        <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-semibold text-emerald-300">Componentes Úteis Agora</span>
            <span className="font-mono text-[9px] text-carnival-muted">
              Livre: {Math.max(0, effective.effectiveGold - diff.extraLifeGold)}g
            </span>
          </div>
          {usefulComponentsNow.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {usefulComponentsNow.map((comp) => (
                <GameIcon
                  key={comp.id}
                  kind="item"
                  id={comp.id}
                  name={comp.name}
                  size="sm"
                  costGold={comp.cost}
                  ringClass={
                    comp.isRouteFeed
                      ? "border-carnival-gold/80"
                      : "border-emerald-500/60"
                  }
                  badgeText={comp.isRouteFeed ? "★" : null}
                  title={`${comp.name} (${comp.cost}g) — componente de: ${comp.feeds.join(", ")}`}
                  onClick={() => {
                    if (!effective.gsiFresh) toggleManualInventoryItem(comp.id);
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="text-[9.5px] text-carnival-muted">
              {effective.effectiveGold < diff.extraLifeGold
                ? `Guarde ouro para a reserva de Vida Extra (${diff.extraLifeGold}g).`
                : "Nenhum componente pendente cabe no saldo acima da reserva."}
            </p>
          )}
        </section>
      )}

      {/* Filtro compacto + SALE / Augment */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-1.5 space-y-1.5">
        <div className="flex items-center gap-1.5 rounded border border-carnival-border bg-carnival-bg px-2 py-1">
          <Search className="h-3 w-3 text-carnival-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Filtrar pool (${hero?.name ?? ""})...`}
            className="w-full bg-transparent text-[10.5px] text-carnival-text placeholder:text-carnival-muted/60 focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-between gap-1.5 text-[9.5px]">
          <button
            type="button"
            onClick={() => setSaleMode((v) => !v)}
            className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-semibold ${
              saleMode
                ? "border-carnival-gold bg-carnival-gold/20 text-carnival-gold"
                : "border-carnival-border bg-carnival-bg text-carnival-muted"
            }`}
          >
            <Tag className="h-2.5 w-2.5" />
            SALE
          </button>
          <select
            aria-label="Augment pré-encaixado na loja"
            value={preSocketRarity}
            onChange={(e) => setPreSocketRarity(e.target.value as AugmentRarity | "none")}
            className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9.5px] text-carnival-text"
          >
            <option value="none">Augment: +0g</option>
            <option value="common">Comum (+250g)</option>
            <option value="uncommon">Incomum (+500g)</option>
            <option value="rare">Raro (+800g)</option>
            <option value="legendary">Lendário (+1.200g)</option>
            <option value="eldritch">Eldritch (+0g)</option>
          </select>
        </div>
      </section>

      {/* Grade visual compacta de Antiguidades Permitidas */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5 text-[10px]">
          <span className="font-semibold text-carnival-gold">
            Pool Permitido ({allowedRanked.length})
          </span>
          <span className="text-[9.5px] text-carnival-muted">
            Ignorados (-50%): {skippedItemIds.length}
          </span>
        </div>

        {!poolVerified ? (
          <div className="rounded-lg border border-amber-500/45 bg-amber-950/35 p-2 text-[10.5px] text-amber-200">
            <div className="font-semibold">
              Pool de Antiguidades não verificado para {hero?.name ?? "este herói"}
            </div>
            <p className="mt-0.5 text-[10px] opacity-90">
              {hero?.allowed_antiques_count_observed != null
                ? `${hero.allowed_antiques_count_observed} antiguidades observadas visualmente no Slide 2, mas a lista nominal ainda não foi verificada.`
                : "A lista nominal de antiguidades permitidas ainda não foi verificada."}{" "}
              Nenhum item é bloqueado silenciosamente como proibido.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-5 gap-1.5 rounded-lg border border-carnival-border bg-carnival-panel/70 p-2">
              {allowedRanked.map(({ antique, matchesRoute }) => {
                const evalRes = evaluateShopOffer({
                  offer: {
                    itemId: antique.id,
                    name: antique.name,
                    basePrice: antique.total_cost ?? 0,
                    onSale: saleMode,
                    preSocketedRarities: preSocketRarity === "none" ? [] : [preSocketRarity],
                  },
                  heroId: effective.effectiveHeroId,
                  route: activeRoute,
                  ownedInventoryItems: effectiveInventory,
                  skippedItemIds,
                  currentGold: effective.effectiveGold,
                  chapter,
                  extraLifeReserveGold: diff.extraLifeGold,
                });

                const isSkipped = skippedItemIds.includes(antique.id);
                const isSelected = activeEntry?.antique.id === antique.id;
                const isOwned = ownedSet.has(normalizeItemId(antique.id));
                const comps = antique.components ?? [];
                const ownedComps = comps.filter((c) => ownedSet.has(normalizeItemId(c))).length;

                const canBuyNow =
                  evalRes.buyNowAllowed === true &&
                  (evalRes.verdict === "must_buy" || evalRes.verdict === "good_buy");
                const reserveHold =
                  evalRes.affordable === true && evalRes.breaksExtraLifeReserve === true;

                const ringClass = isSelected
                  ? "border-carnival-gold ring-2 ring-carnival-gold/80"
                  : isSkipped
                  ? "border-rose-500/80"
                  : canBuyNow
                  ? "border-emerald-400"
                  : reserveHold || ownedComps > 0
                  ? "border-amber-400/80"
                  : "border-carnival-border/70";

                const badgeText = matchesRoute
                  ? "★"
                  : ownedComps > 0
                  ? `${ownedComps}/${comps.length}`
                  : null;
                const badgeClass = matchesRoute
                  ? "bg-carnival-gold text-carnival-bg"
                  : "bg-amber-500 text-slate-950";

                return (
                  <div key={antique.id} className="flex justify-center">
                    <GameIcon
                      kind="item"
                      id={antique.id}
                      name={antique.name}
                      size="lg"
                      owned={isOwned}
                      costGold={antique.total_cost != null ? antique.total_cost + evalRes.inflatedByGold : null}
                      badgeText={badgeText}
                      badgeClass={badgeClass}
                      ringClass={ringClass}
                      dimmed={!canBuyNow && !reserveHold && ownedComps === 0 && !isSelected && !isOwned}
                      title={`${antique.name} (${antique.total_cost ?? "?"}g)`}
                      onClick={() => setSelectedAntiqueId(antique.id)}
                    />
                  </div>
                );
              })}
            </div>

            {/* Card único de detalhe + receita visual da antiguidade selecionada */}
            {activeEntry && activeEval && (
              <div className="rounded-lg border border-carnival-gold/45 bg-carnival-card/90 p-2 space-y-1.5 text-[10.5px]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <GameIcon
                      kind="item"
                      id={activeEntry.antique.id}
                      name={activeEntry.antique.name}
                      size="md"
                      owned={ownedSet.has(normalizeItemId(activeEntry.antique.id))}
                    />
                    <div className="min-w-0">
                      <div className="truncate font-bold text-carnival-text">
                        {activeEntry.antique.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[9.5px] text-carnival-muted">
                        <span className="font-mono text-carnival-gold">
                          {activeEntry.antique.total_cost != null
                            ? `${activeEntry.antique.total_cost + activeEval.inflatedByGold}g${
                                activeEval.inflatedByGold > 0 ? ` (+${activeEval.inflatedByGold})` : ""
                              }`
                            : "custo n/v"}
                        </span>
                        <span>•</span>
                        <span>
                          {activeEntry.antique.augment_slots != null
                            ? `${activeEntry.antique.augment_slots} sockets`
                            : "sockets n/v"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleSkippedItem(activeEntry.antique.id)}
                    className={`flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                      skippedItemIds.includes(activeEntry.antique.id)
                        ? "bg-rose-600 text-white"
                        : "bg-carnival-bg text-carnival-muted hover:text-rose-300"
                    }`}
                  >
                    <Percent className="h-2.5 w-2.5" />
                    {skippedItemIds.includes(activeEntry.antique.id) ? "-50%" : "Passar"}
                  </button>
                </div>

                {/* Veredito explícito */}
                <div className="flex flex-wrap items-center gap-1">
                  {activeEntry.matchesRoute && (
                    <span className="rounded bg-carnival-gold/20 px-1.5 py-0.5 text-[8.5px] font-bold text-carnival-gold">
                      ROTA
                    </span>
                  )}
                  {activeEval.buyNowAllowed === false ? (
                    <span className="rounded border border-amber-500/40 bg-amber-500/20 px-1.5 py-0.5 text-[8.5px] font-bold text-amber-200">
                      {activeEval.affordable === false
                        ? "NÃO COMPRAR AGORA (SEM OURO)"
                        : "NÃO COMPRAR AGORA (RESERVA)"}
                    </span>
                  ) : activeEval.verdict === "must_buy" ? (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[8.5px] font-bold text-emerald-300">
                      COMPRAR AGORA
                    </span>
                  ) : activeEval.verdict === "good_buy" ? (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[8.5px] font-bold text-sky-200">
                      BOA OPÇÃO
                    </span>
                  ) : null}
                </div>

                {activeEval.holdReason && (
                  <div className="rounded border border-amber-500/35 bg-amber-950/40 px-1.5 py-0.5 text-[9.5px] text-amber-200">
                    {activeEval.holdReason}
                  </div>
                )}

                {activeEval.skipPenaltyWarning && (
                  <div className="flex items-start gap-1 rounded bg-rose-950/55 p-1 text-[9.5px] text-rose-200">
                    <AlertOctagon className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
                    <span>{activeEval.skipPenaltyWarning}</span>
                  </div>
                )}

                {/* Receita visual com ícones */}
                {activeExpanded && (
                  <div className="rounded border border-carnival-border/70 bg-carnival-bg/85 p-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="font-semibold text-carnival-muted">Receita</span>
                      <span className="font-mono text-carnival-gold">
                        Falta {activeExpanded.remainingCost}g
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {(activeEntry.antique.components ?? []).map((compId, idx) => {
                        const norm = normalizeItemId(compId);
                        const base = getBaseItemById(norm);
                        const sub = getAntiqueById(norm);
                        const name = base?.name ?? sub?.name ?? norm.replace(/_/g, " ");
                        const compOwned = ownedSet.has(norm);
                        return (
                          <div key={`${compId}-${idx}`} className="flex items-center gap-1">
                            {idx > 0 && <span className="text-[9px] text-carnival-muted">+</span>}
                            <GameIcon
                              kind="item"
                              id={norm}
                              name={name}
                              size="sm"
                              owned={compOwned}
                              costGold={base?.cost ?? sub?.total_cost ?? null}
                              ringClass={compOwned ? "border-emerald-500/80" : "border-carnival-border"}
                              title={`${name}${compOwned ? " (possui)" : ""}`}
                              onClick={
                                !effective.gsiFresh
                                  ? () => toggleManualInventoryItem(norm)
                                  : undefined
                              }
                            />
                          </div>
                        );
                      })}
                      {activeEntry.antique.recipe_cost != null && activeEntry.antique.recipe_cost > 0 && (
                        <>
                          <span className="text-[9px] text-carnival-muted">+</span>
                          <span className="rounded border border-carnival-border bg-carnival-panel px-1.5 py-0.5 font-mono text-[9px] text-carnival-gold">
                            {activeEntry.antique.recipe_cost}g
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </section>

      {/* Avaliador Rápido de Eldritch */}
      <section className="rounded-lg border border-carnival-eldritch/40 bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-center gap-1 text-[10.5px] font-semibold text-purple-200">
            <Flame className="h-3.5 w-3.5 text-carnival-eldritch" />
            Eldritch ({effectiveDamageProfile.toUpperCase()})
          </span>
          <select
            value={selectedEldritchId}
            onChange={(e) => setSelectedEldritchId(e.target.value)}
            className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9.5px] text-carnival-text"
          >
            {eldritchList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        {!routeProfileKnown && (
          <div className="flex items-center justify-between gap-2 rounded border border-amber-500/35 bg-amber-950/30 px-1.5 py-0.5 text-[9px] text-amber-200">
            <span>Perfil da rota desconhecido:</span>
            <select
              value={manualDamageProfile}
              onChange={(e) =>
                setManualDamageProfile(e.target.value as Exclude<DamageProfile, "unknown">)
              }
              className="rounded border border-amber-500/40 bg-carnival-bg px-1 py-0.5 text-[9px] text-amber-100"
            >
              <option value="magic">Magic</option>
              <option value="physical">Physical</option>
              <option value="pure">Pure</option>
              <option value="support">Support</option>
            </select>
          </div>
        )}

        {eldritchEval && (
          <div
            className={`rounded border p-1.5 text-[10px] ${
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
          </div>
        )}
      </section>
    </div>
  );
}
