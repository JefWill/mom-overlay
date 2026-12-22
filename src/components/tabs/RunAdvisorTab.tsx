import { useState } from "react";
import { AlertTriangle, ArrowRightLeft, Coins, Sparkles, Users } from "lucide-react";
import {
  checkExtraLifeReserve,
  getAllHeroes,
  getBuildForSouvenir,
  getDifficultyProfile,
  getHeroById,
  getRerollAdvice,
  getSouvenirById,
  getSouvenirPivotNote,
  validateItemSupportAugment,
} from "@/engine";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";
import { GameIcon } from "@/components/GameIcon";

export function RunAdvisorTab() {
  const {
    gsi,
    manualHeroId,
    manualHeroOverride,
    difficultyTier,
    setDifficultyTier,
    chapter,
    setChapter,
    activeSouvenir,
    setActiveSouvenir,
    manualGold,
    setManualGold,
    manualInventory,
  } = useOverlayStore();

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
  const resolvedBuild = getBuildForSouvenir(hero.id, activeSouvenir);
  const activeRoute = resolvedBuild.route;

  const effectiveGold = effective.effectiveGold;
  const diff = getDifficultyProfile(difficultyTier);
  const lifeCheck = checkExtraLifeReserve(effectiveGold, difficultyTier);
  const rerollAdvice = getRerollAdvice(chapter, effectiveGold, diff.extraLifeGold);
  const pivotNote = activeRoute
    ? getSouvenirPivotNote(activeRoute, activeSouvenir)
    : null;

  const extraChargeValidation = validateItemSupportAugment(
    "item_extra_charge",
    checkAugmentItem
  );

  return (
    <div className="space-y-2">
      {/* Controles compactos: Dificuldade, Capítulo, Souvenir e Ouro manual */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="text-[9.5px] text-carnival-muted">
              Dificuldade ({diff.name})
            </label>
            <div className="mt-0.5 flex items-center gap-0.5">
              {[1, 2, 3, 4, 5, 6].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDifficultyTier(t)}
                  className={`flex-1 rounded py-0.5 text-[9.5px] font-bold ${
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

          <div>
            <label className="text-[9.5px] text-carnival-muted">Capítulo / Ouro</label>
            <div className="mt-0.5 flex items-center gap-1">
              {([1, 2, 3] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setChapter(c)}
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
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
                className="w-full rounded border border-carnival-border bg-carnival-bg px-1 py-0.5 text-right font-mono text-[10px] text-carnival-gold disabled:opacity-70"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="text-[9.5px] text-carnival-muted">Souvenir Ativo</label>
          <select
            value={activeSouvenir}
            disabled={hero.known_souvenir_ids.length === 0}
            onChange={(e) => setActiveSouvenir(e.target.value)}
            className="mt-0.5 w-full rounded border border-carnival-border bg-carnival-bg px-1.5 py-1 text-[10.5px] text-carnival-text focus:border-carnival-gold focus:outline-none disabled:opacity-60"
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

        {pivotNote && (
          <div className="flex items-start gap-1.5 rounded border border-amber-500/40 bg-amber-950/35 p-1.5 text-[10px] text-amber-200">
            <ArrowRightLeft className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />
            <span>{pivotNote}</span>
          </div>
        )}
      </section>

      {/* Reserva de Vida Extra + Reroll */}
      <section className="space-y-1">
        <div
          className={`flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] ${
            lifeCheck.hasEnough
              ? "border-emerald-500/40 bg-emerald-950/30 text-emerald-200"
              : "border-rose-500/50 bg-rose-950/40 text-rose-200"
          }`}
        >
          <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <div className="font-semibold">
              Vida Extra: {diff.extraLifeGold}g • Rollover {diff.goldRolloverPct}%
            </div>
            <div className="text-[9.5px] opacity-90">
              {lifeCheck.alertMessage ?? "Reserva de Vida Extra garantida."}
            </div>
          </div>
        </div>
        <div className="rounded-lg border border-carnival-border bg-carnival-panel/80 px-2 py-1 text-[9.5px] text-carnival-muted">
          {rerollAdvice.message}
        </div>
      </section>

      {/* Resumo da Build Empírica */}
      {activeRoute && (
        <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1 text-[10.5px]">
            <span className="truncate font-bold text-carnival-gold">
              {resolvedBuild.isSouvenirSpecific && activeSouvenir
                ? `${hero.name} — ${getSouvenirById(activeSouvenir)?.name ?? activeSouvenir}`
                : activeRoute.name}
            </span>
            <span className="shrink-0 font-mono text-[9.5px] text-carnival-muted">
              {resolvedBuild.overallWinRatePct ?? "?"}% / H+{" "}
              {resolvedBuild.harlequinPlusWinRatePct ?? "?"}%
            </span>
          </div>
          {resolvedBuild.augmentToChase && (
            <div className="text-[10px] text-carnival-muted">
              Augment alvo:{" "}
              <strong className="text-purple-200">{resolvedBuild.augmentToChase}</strong>
              {" • "}
              <span>{resolvedBuild.souvenirRunsText ?? "amostra n/v"}</span>
            </div>
          )}

          {/* Top Augments */}
          {activeRoute.priority_augments.length > 0 && (
            <div className="space-y-0.5 border-t border-carnival-border/70 pt-1.5">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-purple-200">
                <Sparkles className="h-3 w-3 text-carnival-eldritch" />
                <span>Augments observados</span>
              </div>
              {activeRoute.priority_augments.map((aug) => (
                <div
                  key={`${aug.source_ability_or_souvenir ?? "src"}-${aug.label}`}
                  className="flex items-center justify-between gap-1 text-[9.5px] text-carnival-muted"
                >
                  <span className="truncate">
                    <strong className="text-carnival-text">{aug.label}</strong>
                    {aug.source_ability_or_souvenir
                      ? ` (${aug.source_ability_or_souvenir})`
                      : ""}
                  </span>
                  <span className="shrink-0 font-mono">
                    {aug.overall_win_rate_pct ?? "?"}% / H+{" "}
                    {aug.harlequin_plus_win_rate_pct ?? "?"}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Pares de Souvenirs */}
          {activeRoute.top_souvenir_pairs.length > 0 && (
            <div className="space-y-0.5 border-t border-carnival-border/70 pt-1.5">
              <div className="text-[10px] font-semibold text-carnival-gold">
                Melhores pares de souvenirs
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
                    {pair.harlequin_plus_win_rate_pct ?? "?"}%
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Destaques de NPCs */}
          {activeRoute.npc_highlights.length > 0 && (
            <div className="space-y-1 border-t border-carnival-border/70 pt-1.5">
              <div className="text-[10px] font-semibold text-carnival-gold">
                NPCs prioritários
              </div>
              <div className="flex flex-wrap gap-1">
                {activeRoute.npc_highlights.map((npc) => (
                  <span
                    key={`${npc.npc}-${npc.option}`}
                    className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9px] text-carnival-text"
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

          {/* Sinergia de Aliados com mini retratos */}
          {(activeRoute.best_allies.length > 0 || activeRoute.worst_allies.length > 0) && (
            <div className="space-y-1.5 border-t border-carnival-border/70 pt-1.5">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-carnival-gold">
                <Users className="h-3 w-3" />
                <span>Sinergia de aliados (delta p.p.)</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="space-y-1">
                  <div className="text-[8.5px] font-bold uppercase text-emerald-300">Melhores</div>
                  <div className="flex flex-wrap gap-1">
                    {activeRoute.best_allies.map((ally) => {
                      const allyHero = getHeroById(ally.hero_id);
                      return (
                        <div key={ally.hero_id} className="flex flex-col items-center">
                          <GameIcon
                            kind="hero"
                            id={ally.hero_id}
                            name={allyHero?.name ?? ally.hero_id}
                            size="xs"
                            ringClass="border-emerald-500/60"
                          />
                          <span className="font-mono text-[8.5px] text-emerald-300">
                            +{ally.delta_pp}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="text-[8.5px] font-bold uppercase text-rose-300">Piores</div>
                  <div className="flex flex-wrap gap-1">
                    {activeRoute.worst_allies.map((ally) => {
                      const allyHero = getHeroById(ally.hero_id);
                      return (
                        <div key={ally.hero_id} className="flex flex-col items-center">
                          <GameIcon
                            kind="hero"
                            id={ally.hero_id}
                            name={allyHero?.name ?? ally.hero_id}
                            size="xs"
                            ringClass="border-rose-500/60"
                            dimmed
                          />
                          <span className="font-mono text-[8.5px] text-rose-300">
                            {ally.delta_pp}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Validador Item Extra Charge */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1">
        <div className="flex items-center justify-between gap-2 text-[9.5px]">
          <span className="text-carnival-muted">Testar Item Extra Charge em:</span>
          <select
            value={checkAugmentItem}
            onChange={(e) => setCheckAugmentItem(e.target.value)}
            className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9.5px] text-carnival-text"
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
          <div className="flex items-start gap-1 rounded border border-rose-500/40 bg-rose-950/50 p-1.5 text-[9.5px] text-rose-200">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-rose-400" />
            <span>{extraChargeValidation.warning}</span>
          </div>
        )}
      </section>
    </div>
  );
}
