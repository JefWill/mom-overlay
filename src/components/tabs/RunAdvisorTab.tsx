import { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Circle,
  Coins,
  Info,
  Sparkles,
  Users,
} from "lucide-react";
import {
  checkExtraLifeReserve,
  expandAntiqueRecipe,
  getAllHeroes,
  getCatalogItemById,
  getDifficultyProfile,
  getHeroById,
  getRerollAdvice,
  getRoutesForHero,
  getSouvenirById,
  getSouvenirPivotNote,
  validateItemSupportAugment,
} from "@/engine";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";

export function RunAdvisorTab() {
  const {
    gsi,
    manualHeroId,
    manualHeroOverride,
    setManualHeroId,
    clearManualHeroOverride,
    difficultyTier,
    setDifficultyTier,
    chapter,
    setChapter,
    activeSouvenir,
    setActiveSouvenir,
    manualGold,
    setManualGold,
    manualInventory,
    toggleManualInventoryItem,
  } = useOverlayStore();

  const [selectedRecipeTarget, setSelectedRecipeTarget] = useState<string | null>(null);
  const [checkAugmentItem, setCheckAugmentItem] = useState("euls_scepter");

  const effective = selectEffectiveState({
    gsi,
    manualHeroId,
    manualHeroOverride,
    manualGold,
    manualInventory,
  });

  const heroes = getAllHeroes();
  const hero = getHeroById(effective.effectiveHeroId) ?? heroes[0];
  const isHeroVerified =
    hero.provenance.verification_status === "verified_from_image" ||
    hero.provenance.verification_status === "verified_primary_game";

  const routes = getRoutesForHero(hero.id);
  const activeRoute = routes[0] ?? null;

  const effectiveGold = effective.effectiveGold;
  const effectiveInventory = effective.effectiveInventory;

  const diff = getDifficultyProfile(difficultyTier);
  const lifeCheck = checkExtraLifeReserve(effectiveGold, difficultyTier);
  const rerollAdvice = getRerollAdvice(chapter, effectiveGold, diff.extraLifeGold);
  const pivotNote = activeRoute
    ? getSouvenirPivotNote(activeRoute, activeSouvenir)
    : null;

  const chapterKey =
    chapter === 1 ? "chapter_1" : chapter === 2 ? "chapter_2" : "chapter_3";
  const chapterItems = activeRoute?.chapter_buy_order
    ? activeRoute.chapter_buy_order[chapterKey]
    : activeRoute?.core_item_ids_verified ?? [];

  const defaultAntiqueInChapter =
    chapterItems.find((id) => expandAntiqueRecipe(id, effectiveInventory) !== null) ??
    null;

  const recipeTarget = selectedRecipeTarget ?? defaultAntiqueInChapter;
  const expanded = recipeTarget ? expandAntiqueRecipe(recipeTarget, effectiveInventory) : null;

  const extraChargeValidation = validateItemSupportAugment(
    "item_extra_charge",
    checkAugmentItem
  );

  return (
    <div className="space-y-2.5">
      {/* Seleção Rápida (GSI Auto + Fallback Manual 1-2 cliques) */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <div className="flex items-center justify-between gap-1">
              <label className="text-[10px] text-carnival-muted">
                Herói (
                {effective.heroSource === "manual_override"
                  ? "Override"
                  : effective.heroSource === "gsi"
                  ? "GSI"
                  : "Manual"}
                )
              </label>
              {effective.heroSource === "manual_override" && effective.detectedHeroId && (
                <button
                  type="button"
                  onClick={clearManualHeroOverride}
                  className="text-[9px] font-semibold text-carnival-gold hover:underline"
                >
                  Voltar p/ GSI
                </button>
              )}
            </div>
            <select
              value={hero.id}
              onChange={(e) => {
                setManualHeroId(e.target.value);
                setSelectedRecipeTarget(null);
              }}
              className="mt-0.5 w-full rounded border border-carnival-border bg-carnival-bg px-1.5 py-1 text-[11px] text-carnival-text focus:border-carnival-gold focus:outline-none"
            >
              {heroes.map((h) => {
                const verified =
                  h.provenance.verification_status === "verified_from_image" ||
                  h.provenance.verification_status === "verified_primary_game";
                return (
                  <option key={h.id} value={h.id}>
                    {h.name} {verified ? "✓" : "(não verificado)"}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-carnival-muted">
              Dificuldade ({diff.name})
            </label>
            <div className="mt-0.5 flex items-center gap-1">
              {[1, 2, 3, 4, 5, 6].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDifficultyTier(t)}
                  className={`flex-1 rounded py-1 text-[10px] font-bold ${
                    difficultyTier === t
                      ? "bg-carnival-crimson text-white"
                      : "bg-carnival-bg text-carnival-muted hover:text-white"
                  }`}
                >
                  {t === 6 ? "6+" : t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="text-[10px] text-carnival-muted">Souvenir Ativo</label>
            <select
              value={activeSouvenir}
              disabled={hero.known_souvenir_ids.length === 0}
              onChange={(e) => setActiveSouvenir(e.target.value)}
              className="mt-0.5 w-full rounded border border-carnival-border bg-carnival-bg px-1.5 py-1 text-[11px] text-carnival-text focus:border-carnival-gold focus:outline-none disabled:opacity-60"
            >
              {hero.known_souvenir_ids.length === 0 ? (
                <option value="">Sem souvenirs verificados</option>
              ) : (
                hero.known_souvenir_ids.map((sid) => {
                  const rec = getSouvenirById(sid);
                  return (
                    <option key={sid} value={sid}>
                      {rec?.name ?? sid.replace(/_/g, " ")}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div>
            <label className="text-[10px] text-carnival-muted">Capítulo / Ouro</label>
            <div className="mt-0.5 flex items-center gap-1">
              {([1, 2, 3] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChapter(c)}
                  className={`rounded px-1.5 py-1 text-[10px] font-bold ${
                    chapter === c
                      ? "bg-carnival-eldritch text-white"
                      : "bg-carnival-bg text-carnival-muted"
                  }`}
                >
                  C{c}
                </button>
              ))}
              <input
                type="number"
                value={effectiveGold}
                disabled={effective.gsiFresh}
                onChange={(e) => setManualGold(Number(e.target.value))}
                className="w-full rounded border border-carnival-border bg-carnival-bg px-1.5 py-1 text-right font-mono text-[11px] text-carnival-gold"
              />
            </div>
          </div>
        </div>

        {!isHeroVerified && (
          <div className="flex items-start gap-1.5 rounded border border-amber-500/45 bg-amber-950/35 p-2 text-[10.5px] text-amber-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>{hero.name}</strong> ainda não foi verificado no vertical slice.
              Souvenirs, builds e pool de antiguidades permanecem vazios/não verificados
              (nenhum dado foi inventado). Heróis com slice verificado:{" "}
              <strong>Kunkka</strong>, <strong>Legion Commander</strong> e{" "}
              <strong>Sniper</strong>.
            </span>
          </div>
        )}

        {pivotNote && (
          <div className="flex items-start gap-1.5 rounded border border-amber-500/40 bg-amber-950/35 p-1.5 text-[10.5px] text-amber-200">
            <ArrowRightLeft className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>{pivotNote}</span>
          </div>
        )}
      </section>

      {/* Alertas de Economia e Reserva de Vida Extra */}
      <section className="space-y-1.5">
        <div
          className={`flex items-start gap-1.5 rounded-lg border p-2 text-[11px] ${
            lifeCheck.hasEnough
              ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
              : "border-rose-500/50 bg-rose-950/40 text-rose-200"
          }`}
        >
          <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <div className="font-semibold">
              Vida Extra ({diff.name}): {diff.extraLifeGold}g • Rollover {diff.goldRolloverPct}%
            </div>
            <div className="text-[10.5px] opacity-90">
              {lifeCheck.alertMessage ?? "Reserva de Vida Extra garantida."}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-carnival-border bg-carnival-panel/80 px-2 py-1.5 text-[10.5px] text-carnival-muted">
          {rerollAdvice.message}
        </div>
      </section>

      {/* Build Empírica & Itens Core Verificados */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center justify-between gap-1">
          <span className="font-bold text-carnival-gold">
            {activeRoute ? activeRoute.name : `Sem build verificada — ${hero.name}`}
          </span>
          {activeRoute && (
            <span className="rounded bg-carnival-eldritch/25 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-purple-200">
              {activeRoute.damage_profile === "unknown"
                ? "empírica • perfil n/v"
                : activeRoute.damage_profile}
            </span>
          )}
        </div>

        {activeRoute && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-carnival-muted">
            <span>
              Herói:{" "}
              <strong className="text-carnival-text">
                {activeRoute.empirical.hero_overall_win_rate_pct ?? "?"}% WR
              </strong>{" "}
              ({activeRoute.empirical.hero_total_runs_exact?.toLocaleString("pt-BR") ?? "n/v"} runs)
            </span>
            <span>•</span>
            <span>
              {getSouvenirById(activeRoute.starting_souvenir_id)?.name ??
                activeRoute.starting_souvenir_id}
              :{" "}
              <strong className="text-carnival-gold">
                {activeRoute.empirical.souvenir_overall_win_rate_pct ?? "?"}%
              </strong>{" "}
              / H+ {activeRoute.empirical.souvenir_harlequin_plus_win_rate_pct ?? "?"}% (
              {activeRoute.empirical.souvenir_runs_text ?? "amostra n/v"})
            </span>
          </div>
        )}

        {chapterItems.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {chapterItems.map((itemId) => {
              const catalogItem = getCatalogItemById(itemId);
              const isAntique = expandAntiqueRecipe(itemId, effectiveInventory) !== null;
              const isOwned = effectiveInventory.some(
                (inv) => inv.replace(/^item_/, "") === itemId
              );
              const label = catalogItem?.name ?? itemId.replace(/_/g, " ");
              const costLabel =
                catalogItem && catalogItem.cost === null ? " • custo n/v" : "";
              return (
                <button
                  key={itemId}
                  type="button"
                  onClick={() => {
                    if (isAntique) setSelectedRecipeTarget(itemId);
                    else if (!effective.gsiFresh) toggleManualInventoryItem(itemId);
                  }}
                  className={`rounded border px-2 py-1 text-[10.5px] font-medium transition ${
                    isOwned
                      ? "border-emerald-500/60 bg-emerald-950/40 text-emerald-200"
                      : recipeTarget === itemId
                      ? "border-carnival-gold bg-carnival-gold/15 text-carnival-gold"
                      : "border-carnival-border bg-carnival-bg text-carnival-text hover:border-carnival-eldritch"
                  }`}
                >
                  {label}
                  <span className="text-[9px] text-carnival-muted">{costLabel}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[10px] text-carnival-muted">
            Nenhum core item verificado para este herói nesta rodada.
          </p>
        )}

        {activeRoute && activeRoute.unverified_core_item_slots.length > 0 && (
          <div className="space-y-1">
            {activeRoute.unverified_core_item_slots.map((slot) => (
              <div
                key={`${slot.slot}-${slot.evidence}`}
                className="flex items-start gap-1.5 rounded border border-amber-500/40 bg-amber-950/30 p-1.5 text-[10px] text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  <strong>Core item #{slot.slot} (unverified_icon):</strong>{" "}
                  <code>{slot.evidence}</code> — {slot.notes}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeRoute?.augment_to_chase && (
          <div className="text-[10px] text-carnival-muted">
            Augment alvo no slide:{" "}
            <strong className="text-purple-200">{activeRoute.augment_to_chase}</strong>
          </div>
        )}

        {/* Árvore Recursiva de Componentes (quando houver receita legada compatível) */}
        {expanded && (
          <div className="rounded border border-carnival-border/80 bg-carnival-bg/80 p-2 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-carnival-text">
                Receita (legado): {expanded.targetName}
              </span>
              <span className="font-mono text-carnival-gold">
                Falta {expanded.remainingCost}g / {expanded.totalCost}g
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {expanded.baseComponents.map((comp, idx) => (
                <button
                  key={`${comp.id}-${idx}`}
                  type="button"
                  disabled={effective.gsiFresh}
                  onClick={() => toggleManualInventoryItem(comp.id)}
                  className={`flex items-center justify-between rounded px-1.5 py-1 text-[10px] ${
                    comp.owned
                      ? "bg-emerald-950/50 text-emerald-300 border border-emerald-500/40"
                      : "bg-carnival-panel text-carnival-muted border border-carnival-border/60 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-1 truncate">
                    {comp.owned ? (
                      <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="h-3 w-3 shrink-0 opacity-50" />
                    )}
                    <span className="truncate">{comp.name}</span>
                  </span>
                  <span className="font-mono">{comp.cost}g</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Top Augments + Pares / NPCs / Aliados (camada empírica) */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-purple-200">
          <Sparkles className="h-3.5 w-3.5 text-carnival-eldritch" />
          <span>Augments Observados & Validador</span>
        </div>
        {activeRoute && activeRoute.priority_augments.length > 0 ? (
          <ul className="space-y-1 text-[10.5px] text-carnival-muted">
            {activeRoute.priority_augments.map((aug) => (
              <li
                key={`${aug.source_ability_or_souvenir ?? "src"}-${aug.label}`}
                className="flex items-start justify-between gap-1.5"
              >
                <span>
                  <span className="text-carnival-gold">•</span>{" "}
                  <strong className="text-carnival-text">{aug.label}</strong>
                  {aug.source_ability_or_souvenir
                    ? ` (${aug.source_ability_or_souvenir})`
                    : ""}
                </span>
                <span className="shrink-0 font-mono text-[9.5px]">
                  {aug.overall_win_rate_pct ?? "?"}% / H+{" "}
                  {aug.harlequin_plus_win_rate_pct ?? "?"}%
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[10px] text-carnival-muted">
            Adjacent Amplifier acima/abaixo do augment principal • Item Extra Charge apenas
            em itens com recarga ativa.
          </p>
        )}

        {activeRoute && activeRoute.top_souvenir_pairs.length > 0 && (
          <div className="border-t border-carnival-border/70 pt-1.5 space-y-1">
            <div className="text-[10px] font-semibold text-carnival-gold">
              Melhores pares de souvenirs (empírico)
            </div>
            {activeRoute.top_souvenir_pairs.map((pair) => (
              <div
                key={pair.souvenir_ids.join("+")}
                className="flex items-center justify-between gap-1 text-[9.5px] text-carnival-muted"
              >
                <span className="truncate">
                  {pair.souvenir_ids
                    .map((sid) => getSouvenirById(sid)?.name ?? sid)
                    .join(" + ")}
                </span>
                <span className="shrink-0 font-mono">
                  {pair.overall_win_rate_pct ?? "?"}% / H+{" "}
                  {pair.harlequin_plus_win_rate_pct ?? "?"}% • med{" "}
                  {pair.median_damage_text ?? "n/v"}
                </span>
              </div>
            ))}
          </div>
        )}

        {activeRoute && activeRoute.npc_highlights.length > 0 && (
          <div className="border-t border-carnival-border/70 pt-1.5 space-y-1">
            <div className="text-[10px] font-semibold text-carnival-gold">
              Destaques de NPCs (empírico)
            </div>
            <div className="flex flex-wrap gap-1">
              {activeRoute.npc_highlights.map((npc) => (
                <span
                  key={`${npc.npc}-${npc.option}`}
                  className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9.5px] text-carnival-text"
                >
                  {npc.npc}: {npc.option}{" "}
                  <span className="font-mono text-emerald-300">
                    {npc.delta_pp != null && npc.delta_pp > 0 ? `+${npc.delta_pp}` : npc.delta_pp}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}

        {activeRoute &&
          (activeRoute.best_allies.length > 0 || activeRoute.worst_allies.length > 0) && (
            <div className="border-t border-carnival-border/70 pt-1.5 text-[9.5px] text-carnival-muted space-y-0.5">
              <div className="flex items-center gap-1 font-semibold text-carnival-gold">
                <Users className="h-3 w-3" />
                <span>Sinergia de aliados (delta p.p.)</span>
              </div>
              <div>
                <span className="text-emerald-300">Melhores: </span>
                {activeRoute.best_allies
                  .map(
                    (a) =>
                      `${getHeroById(a.hero_id)?.name ?? a.hero_id} (+${a.delta_pp})`
                  )
                  .join(", ")}
              </div>
              <div>
                <span className="text-rose-300">Piores: </span>
                {activeRoute.worst_allies
                  .map(
                    (a) =>
                      `${getHeroById(a.hero_id)?.name ?? a.hero_id} (${a.delta_pp})`
                  )
                  .join(", ")}
              </div>
            </div>
          )}

        <div className="mt-1.5 border-t border-carnival-border/70 pt-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="text-carnival-muted">Testar Item Extra Charge em:</span>
            <select
              value={checkAugmentItem}
              onChange={(e) => setCheckAugmentItem(e.target.value)}
              className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[10px] text-carnival-text"
            >
              <option value="euls_scepter">Eul's Scepter</option>
              <option value="blink_dagger">Blink Dagger</option>
              <option value="guardian_greaves">Guardian Greaves</option>
              <option value="kaya_and_sange">Kaya & Sange (Passivo)</option>
              <option value="daedalus">Daedalus (Passivo)</option>
              <option value="spell_prism">Spell Prism (Passivo)</option>
            </select>
          </div>
          {!extraChargeValidation.valid && extraChargeValidation.warning && (
            <div className="mt-1 flex items-start gap-1 rounded bg-rose-950/50 p-1.5 text-[10px] text-rose-200 border border-rose-500/40">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{extraChargeValidation.warning}</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
