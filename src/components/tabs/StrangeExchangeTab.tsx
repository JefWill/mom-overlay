import { Calculator, Lock, Sparkles, Unlock } from "lucide-react";
import {
  getStrangeExchangeData,
  optimizeStrangeExchange,
} from "@/engine";
import { useOverlayStore } from "@/store/useOverlayStore";

export function StrangeExchangeTab() {
  const {
    strangeExchangePoints,
    setStrangeExchangePoints,
    allowHighFortune,
    setAllowHighFortune,
    exchangePreferredStyle,
    setExchangePreferredStyle,
    customExchangeRanks,
    setCustomExchangeRanks,
  } = useOverlayStore();

  const seData = getStrangeExchangeData();
  const optimal = optimizeStrangeExchange(strangeExchangePoints, {
    allowHighFortuneForAugmentStack: allowHighFortune,
    preferredStyle: exchangePreferredStyle,
  });

  const activeRanks = customExchangeRanks ?? optimal.trackRanks;

  const handleToggleNode = (trackId: string, rank: number) => {
    const current = activeRanks[trackId] ?? 0;
    const nextRank = current === rank ? rank - 1 : rank;
    setCustomExchangeRanks({
      ...activeRanks,
      [trackId]: Math.max(0, Math.min(8, nextRank)),
    });
  };

  return (
    <div className="space-y-2.5">
      {/* Controles de Pontos + Ordem Ótima */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <label className="text-[10px] text-carnival-muted">
              Pontos Disponíveis (0–146)
            </label>
            <input
              type="number"
              min={0}
              max={146}
              value={strangeExchangePoints}
              onChange={(e) => setStrangeExchangePoints(Number(e.target.value))}
              className="mt-0.5 w-24 rounded border border-carnival-border bg-carnival-bg px-2 py-1 font-mono text-xs font-bold text-carnival-gold"
            />
          </div>

          <div className="flex-1 text-right">
            <label className="text-[10px] text-carnival-muted block">Foco</label>
            <div className="mt-0.5 inline-flex rounded border border-carnival-border bg-carnival-bg p-0.5">
              {(["balanced", "magic", "physical"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setExchangePreferredStyle(st)}
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                    exchangePreferredStyle === st
                      ? "bg-carnival-eldritch text-white"
                      : "text-carnival-muted"
                  }`}
                >
                  {st === "balanced" ? "Geral" : st === "magic" ? "Mág." : "Fís."}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCustomExchangeRanks(null)}
          className="flex w-full items-center justify-center gap-1.5 rounded bg-carnival-gold px-3 py-1.5 text-[11px] font-bold text-carnival-bg hover:bg-amber-300"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Aplicar recomendação empírica ({optimal.spentPoints}/{strangeExchangePoints} pts)
        </button>

        <p className="rounded border border-carnival-border/70 bg-carnival-bg/70 px-2 py-1 text-[9.5px] leading-snug text-carnival-muted">
          {optimal.layerNote}
        </p>

        <label className="flex cursor-pointer items-center gap-2 text-[10px] text-carnival-muted">
          <input
            type="checkbox"
            checked={allowHighFortune}
            onChange={(e) => setAllowHighFortune(e.target.checked)}
            className="accent-carnival-eldritch"
          />
          <span>
            Build dependente de stack de Augments (liberar Fortune &gt; 4)
          </span>
        </label>
      </section>

      {/* Grade Interativa 8×8 */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2">
        <div className="mb-1.5 flex items-center justify-between text-[10px] text-carnival-muted">
          <span>Trilhas Lineares (8×8 • 64 nós)</span>
          <span className="flex items-center gap-1">
            {optimal.capstonesLocked ? (
              <>
                <Lock className="h-3 w-3 text-rose-400" /> R8 &lt; 30 pts
              </>
            ) : (
              <>
                <Unlock className="h-3 w-3 text-emerald-400" /> R8 liberado
              </>
            )}
          </span>
        </div>

        <div className="space-y-1">
          {seData.tracks.map((track) => {
            const rank = activeRanks[track.id] ?? 0;
            return (
              <div key={track.id} className="grid grid-cols-[64px_1fr] items-center gap-1">
                <span className="truncate text-[10px] font-semibold text-carnival-text">
                  {track.name}
                </span>
                <div className="grid grid-cols-8 gap-0.5">
                  {track.nodes.map((node) => {
                    const active = node.rank <= rank;
                    const blockedFortune =
                      track.id === "fortune" && node.rank > 4 && !allowHighFortune;
                    const blockedCap = node.is_capstone && optimal.capstonesLocked;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        title={`${node.name} • Custo: ${node.cost} pt(s)`}
                        onClick={() => handleToggleNode(track.id, node.rank)}
                        className={`h-6 rounded text-[9.5px] font-mono font-bold transition ${
                          active
                            ? node.is_capstone
                              ? "bg-carnival-gold text-carnival-bg"
                              : "bg-carnival-eldritch text-white"
                            : blockedFortune || blockedCap
                            ? "border border-rose-500/30 bg-rose-950/30 text-rose-300/60"
                            : "border border-carnival-border bg-carnival-bg text-carnival-muted hover:border-carnival-gold"
                        }`}
                      >
                        {node.cost}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Calculadora de Cogs (20 + 2p) + Avisos */}
      {optimal.nextMilestone && (
        <section className="rounded-lg border border-carnival-gold/40 bg-carnival-card/80 p-2 text-[10.5px]">
          <div className="flex items-center gap-1.5 font-semibold text-carnival-gold">
            <Calculator className="h-3.5 w-3.5" />
            <span>Próximo Marco: {optimal.nextMilestone.label}</span>
          </div>
          <div className="mt-1 text-carnival-text">
            Faltam <strong>{optimal.nextMilestone.pointsNeeded} pts</strong> →{" "}
            <strong className="font-mono text-carnival-gold">
              {optimal.nextMilestone.cogsRequired.toLocaleString("pt-BR")} Cogs
            </strong>{" "}
            <span className="text-[9.5px] text-carnival-muted">(fórmula 20 + 2p)</span>
          </div>
        </section>
      )}

      {optimal.warnings.length > 0 && (
        <div className="space-y-1 text-[10px] text-amber-200/90">
          {optimal.warnings.map((w) => (
            <div
              key={w}
              className="rounded border border-amber-500/30 bg-amber-950/30 px-2 py-1"
            >
              {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
