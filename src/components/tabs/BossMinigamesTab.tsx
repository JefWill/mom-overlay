import { AlertTriangle, RotateCcw, Skull, Sparkles } from "lucide-react";
import {
  getAutomatonCursePenaltyPct,
  getBossTacticalBrief,
  getHeroById,
  getRoutesForHero,
} from "@/engine";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";

const SHUFFLE_SYMBOLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];

export function BossMinigamesTab() {
  const {
    gsi,
    manualHeroId,
    manualHeroOverride,
    manualGold,
    manualInventory,
    difficultyTier,
    insanityWins,
    setInsanityWins,
    zeroLifeDeaths,
    setZeroLifeDeaths,
    shuffleCells,
    selectedShuffleSymbol,
    setSelectedShuffleSymbol,
    clickShuffleCell,
    toggleShuffleMatch,
    resetShuffleBoard,
  } = useOverlayStore();

  const effective = selectEffectiveState({
    gsi,
    manualHeroId,
    manualHeroOverride,
    manualGold,
    manualInventory,
  });

  const brief = getBossTacticalBrief(difficultyTier, insanityWins);
  const hero = getHeroById(effective.effectiveHeroId);
  const isHeroVerified =
    hero?.provenance.verification_status === "verified_from_image" ||
    hero?.provenance.verification_status === "verified_primary_game";
  const activeRoute = getRoutesForHero(effective.effectiveHeroId)[0] ?? null;
  const cursePenalty = getAutomatonCursePenaltyPct(zeroLifeDeaths);

  return (
    <div className="space-y-2.5">
      {/* Checklist Tático do Chefe Final (Cogliacci / Encore / Aghanim) */}
      <section className="rounded-lg border border-carnival-crimson/50 bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-bold text-carnival-gold">
            <Skull className="h-3.5 w-3.5 text-carnival-crimson" />
            <span>Cogliacci • {brief.tierName}</span>
          </div>
          <span className="rounded bg-carnival-bg px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
            Caixa: {brief.rescueBoxHp.toLocaleString("pt-BR")} HP
          </span>
        </div>

        <p className="rounded bg-purple-950/40 border border-carnival-eldritch/40 p-1.5 text-[10.5px] text-purple-100">
          {brief.magicVsPhysicalNote}
        </p>

        <ul className="space-y-1 text-[10.5px] text-carnival-text">
          {brief.wheelMechanics.map((line) => (
            <li key={line} className="flex items-start gap-1.5">
              <span className="text-carnival-crimson">▸</span>
              <span>{line}</span>
            </li>
          ))}
        </ul>

        {brief.encoreWarning && (
          <div className="flex items-start gap-1.5 rounded border border-amber-500/50 bg-amber-950/40 p-1.5 text-[10.5px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>{brief.encoreWarning}</span>
          </div>
        )}

        {brief.aghanimPortalNote && (
          <div className="flex items-start gap-1.5 rounded border border-carnival-eldritch/60 bg-purple-950/50 p-1.5 text-[10.5px] text-purple-200">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-carnival-gold" />
            <span>{brief.aghanimPortalNote}</span>
          </div>
        )}

        {!isHeroVerified && hero && (
          <div className="rounded border border-amber-500/40 bg-amber-950/30 p-1.5 text-[10px] text-amber-200">
            Dados específicos de <strong>{hero.name}</strong> ainda não verificados nesta
            rodada; exibindo apenas briefing geral do chefe.
          </div>
        )}

        {activeRoute && activeRoute.boss_survival_items.length > 0 && (
          <div className="border-t border-carnival-border/70 pt-1.5 text-[10px]">
            <span className="text-carnival-muted">Sobrevivência recomendada: </span>
            <span className="font-semibold text-carnival-gold">
              {activeRoute.boss_survival_items.map((i) => i.replace(/_/g, " ")).join(" • ")}
            </span>
          </div>
        )}

        {/* Automaton Curse + Insanity Wins */}
        <div className="grid grid-cols-2 gap-2 border-t border-carnival-border/70 pt-1.5 text-[10px]">
          <div className="flex items-center justify-between rounded bg-carnival-bg px-2 py-1">
            <span className="text-carnival-muted">Mortes 0 vidas:</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZeroLifeDeaths(zeroLifeDeaths - 1)}
                className="rounded bg-carnival-panel px-1.5 text-carnival-text"
              >
                -
              </button>
              <span className="font-mono font-bold text-rose-300">
                {zeroLifeDeaths} (-{cursePenalty}%)
              </span>
              <button
                type="button"
                onClick={() => setZeroLifeDeaths(zeroLifeDeaths + 1)}
                className="rounded bg-carnival-panel px-1.5 text-carnival-text"
              >
                +
              </button>
            </div>
          </div>

          {difficultyTier >= 6 && (
            <div className="flex items-center justify-between rounded bg-carnival-bg px-2 py-1">
              <span className="text-carnival-muted">Insanity Wins:</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setInsanityWins(insanityWins - 1)}
                  className="rounded bg-carnival-panel px-1.5 text-carnival-text"
                >
                  -
                </button>
                <span className="font-mono font-bold text-carnival-gold">
                  {insanityWins}
                </span>
                <button
                  type="button"
                  onClick={() => setInsanityWins(insanityWins + 1)}
                  className="rounded bg-carnival-panel px-1.5 text-carnival-text"
                >
                  +
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Mystery Shuffle Tracker (Grade Interativa 4×6) */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-bold text-carnival-gold">
              Mystery Shuffle Tracker (4×6)
            </div>
            <div className="text-[9.5px] text-carnival-muted">
              Clique p/ marcar símbolo • Clique direito p/ confirmar par
            </div>
          </div>
          <button
            type="button"
            onClick={resetShuffleBoard}
            className="flex items-center gap-1 rounded border border-carnival-border bg-carnival-bg px-2 py-1 text-[10px] text-carnival-muted hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>

        {/* Paleta de 12 símbolos para os pares */}
        <div className="grid grid-cols-6 gap-1">
          {SHUFFLE_SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setSelectedShuffleSymbol(sym)}
              className={`rounded py-0.5 font-mono text-[10px] font-bold ${
                selectedShuffleSymbol === sym
                  ? "bg-carnival-gold text-carnival-bg"
                  : "bg-carnival-bg text-carnival-muted hover:text-white"
              }`}
            >
              {sym}
            </button>
          ))}
        </div>

        {/* Grade 4 linhas × 6 colunas = 24 baús */}
        <div className="grid grid-cols-6 gap-1">
          {shuffleCells.map((cell, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => clickShuffleCell(idx)}
              onContextMenu={(e) => {
                e.preventDefault();
                toggleShuffleMatch(idx);
              }}
              className={`flex h-9 items-center justify-center rounded border font-mono text-xs font-bold transition ${
                cell.matched
                  ? "border-emerald-500/60 bg-emerald-950/50 text-emerald-300 line-through"
                  : cell.symbol
                  ? "border-carnival-eldritch bg-carnival-eldritch/30 text-carnival-gold"
                  : "border-carnival-border bg-carnival-bg text-carnival-muted/40 hover:border-carnival-gold"
              }`}
            >
              {cell.symbol ?? idx + 1}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
