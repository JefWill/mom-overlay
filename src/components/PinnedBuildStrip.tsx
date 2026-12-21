import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import {
  checkExtraLifeReserve,
  expandAntiqueRecipe,
  getAllHeroes,
  getAntiqueById,
  getBuildForSouvenir,
  getCatalogItemById,
  getDifficultyProfile,
  getHeroById,
  getSouvenirById,
  normalizeItemId,
} from "@/engine";
import { selectEffectiveState } from "@/store/effectiveState";
import { useOverlayStore } from "@/store/useOverlayStore";
import { GameIcon } from "./GameIcon";

export function PinnedBuildStrip() {
  const {
    gsi,
    manualHeroId,
    manualHeroOverride,
    setManualHeroId,
    clearManualHeroOverride,
    difficultyTier,
    activeSouvenir,
    manualGold,
    manualInventory,
    toggleManualInventoryItem,
    selectedRecipeAntiqueId,
    setSelectedRecipeAntiqueId,
  } = useOverlayStore();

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

  const resolvedBuild = getBuildForSouvenir(hero.id, activeSouvenir);
  const activeRoute = resolvedBuild.route;
  const diff = getDifficultyProfile(difficultyTier);
  const lifeCheck = checkExtraLifeReserve(effective.effectiveGold, difficultyTier);
  const ownedSet = new Set(effective.effectiveInventory.map(normalizeItemId));

  const coreIds = resolvedBuild.coreItemIds;
  const ownedCoreCount = coreIds.filter((id) => ownedSet.has(normalizeItemId(id))).length;
  const souvenirId = activeSouvenir || activeRoute?.starting_souvenir_id || "";
  const souvenirName = souvenirId
    ? getSouvenirById(souvenirId)?.name ?? souvenirId.replace(/_/g, " ")
    : null;

  const selectedAntique = selectedRecipeAntiqueId
    ? getAntiqueById(selectedRecipeAntiqueId)
    : undefined;
  const expanded = selectedRecipeAntiqueId
    ? expandAntiqueRecipe(selectedRecipeAntiqueId, effective.effectiveInventory)
    : null;

  return (
    <section className="border-b border-carnival-border bg-carnival-panel/85 px-2 py-1.5 space-y-1.5">
      {/* Linha 1: Herói + Ouro + Reserva de Vida Extra */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <GameIcon kind="hero" id={hero.id} name={hero.name} size="xs" />
          <select
            value={hero.id}
            aria-label="Selecionar herói"
            onChange={(e) => setManualHeroId(e.target.value)}
            className="max-w-[116px] truncate rounded border border-carnival-border/80 bg-carnival-bg px-1 py-0.5 text-[10.5px] font-semibold text-carnival-text focus:border-carnival-gold focus:outline-none"
          >
            {heroes.map((h) => {
              const verified =
                h.provenance.verification_status === "verified_from_image" ||
                h.provenance.verification_status === "verified_primary_game";
              return (
                <option key={h.id} value={h.id}>
                  {h.name} {verified ? "✓" : "*"}
                </option>
              );
            })}
          </select>
          {effective.heroSource === "manual_override" && effective.detectedHeroId && (
            <button
              type="button"
              onClick={clearManualHeroOverride}
              title="Voltar para o herói detectado pela GSI"
              className="rounded bg-carnival-gold/20 px-1 py-0.5 text-[8.5px] font-bold text-carnival-gold hover:bg-carnival-gold/30"
            >
              GSI
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            title={effective.goldSource === "gsi" ? "Ouro via GSI" : "Ouro manual"}
            className="rounded bg-carnival-bg px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-carnival-gold"
          >
            {effective.effectiveGold.toLocaleString("pt-BR")}g
          </span>
          <span
            title={lifeCheck.alertMessage ?? `Reserva de Vida Extra garantida (${diff.extraLifeGold}g)`}
            className={`flex items-center gap-0.5 rounded border px-1 py-0.5 font-mono text-[9px] font-bold ${
              lifeCheck.hasEnough
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                : "border-rose-500/50 bg-rose-950/50 text-rose-300"
            }`}
          >
            {lifeCheck.hasEnough ? (
              <>
                <CheckCircle2 className="h-2.5 w-2.5" />
                ≥{diff.extraLifeGold}
              </>
            ) : (
              <>
                <AlertTriangle className="h-2.5 w-2.5" />-{lifeCheck.deficit}
              </>
            )}
          </span>
          <span
            className={`rounded px-1 py-0.5 text-[8px] font-bold uppercase ${
              effective.gsiFresh
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-slate-800 text-carnival-muted"
            }`}
          >
            {effective.gsiFresh ? "GSI" : "MAN"}
          </span>
        </div>
      </div>

      {/* Linha 2: Sua Build (Souvenir + 4 Core Items com progresso X/4) */}
      {isHeroVerified && coreIds.length > 0 ? (
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            {souvenirId && (
              <>
                <GameIcon
                  kind="souvenir"
                  id={souvenirId}
                  name={souvenirName ?? souvenirId}
                  size="md"
                  ringClass="border-purple-500/60"
                  title={`Souvenir: ${souvenirName}`}
                />
                <span className="h-6 w-px bg-carnival-border/80" />
              </>
            )}
            {coreIds.map((itemId) => {
              const norm = normalizeItemId(itemId);
              const antique = getAntiqueById(norm);
              const catalogItem = getCatalogItemById(norm);
              const name =
                antique?.name ?? catalogItem?.name ?? itemId.replace(/_/g, " ");
              const isOwned = ownedSet.has(norm);
              const isSelected = selectedRecipeAntiqueId === norm;
              const hasRecipe = antique?.components != null && antique.total_cost != null;

              return (
                <GameIcon
                  key={itemId}
                  kind="item"
                  id={norm}
                  name={name}
                  size="md"
                  owned={isOwned}
                  ringClass={
                    isSelected
                      ? "border-carnival-gold ring-1 ring-carnival-gold"
                      : isOwned
                      ? "border-emerald-500/80"
                      : hasRecipe
                      ? "border-purple-400/70"
                      : "border-carnival-border/90"
                  }
                  badgeText={hasRecipe && !isOwned ? "R" : null}
                  badgeClass="bg-purple-600 text-white"
                  title={
                    hasRecipe
                      ? `${name} — clique para ver receita (${antique!.total_cost}g)`
                      : `${name}${isOwned ? " (no inventário)" : ""}`
                  }
                  onClick={() => {
                    if (hasRecipe) {
                      setSelectedRecipeAntiqueId(isSelected ? null : norm);
                    } else if (!effective.gsiFresh) {
                      toggleManualInventoryItem(norm);
                    }
                  }}
                />
              );
            })}
          </div>

          <div className="flex flex-col items-end gap-0.5 text-[9.5px]">
            <span className="font-mono font-bold text-carnival-text">
              {ownedCoreCount}/{coreIds.length}
            </span>
            <div className="h-1.5 w-11 overflow-hidden rounded-full bg-carnival-bg">
              <div
                style={{
                  width: `${Math.round((ownedCoreCount / Math.max(1, coreIds.length)) * 100)}%`,
                }}
                className="h-full rounded-full bg-emerald-500 transition-all"
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 rounded border border-amber-500/35 bg-amber-950/30 px-2 py-1 text-[10px] text-amber-200">
          <Info className="h-3 w-3 shrink-0 text-amber-400" />
          <span className="truncate">
            Herói fora do slice — dados não verificados (use Kunkka, LC ou Sniper).
          </span>
        </div>
      )}

      {/* Receita visual inline ao clicar em uma Antiguidade */}
      {expanded && selectedAntique && (
        <div className="rounded border border-carnival-gold/40 bg-carnival-bg/95 p-1.5 space-y-1">
          <div className="flex items-center justify-between gap-1 text-[9.5px]">
            <span className="truncate font-semibold text-carnival-gold">
              {expanded.targetName}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-mono text-carnival-text">
                Falta <strong className="text-carnival-gold">{expanded.remainingCost}g</strong>
              </span>
              <button
                type="button"
                aria-label="Fechar receita"
                onClick={() => setSelectedRecipeAntiqueId(null)}
                className="rounded p-0.5 text-carnival-muted hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(selectedAntique.components ?? []).map((compId, idx) => {
              const compNorm = normalizeItemId(compId);
              const compAnt = getAntiqueById(compNorm);
              const compName = compAnt?.name ?? compId.replace(/_/g, " ");
              const compOwned = ownedSet.has(compNorm);
              return (
                <div key={`${compId}-${idx}`} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-[9px] text-carnival-muted">+</span>}
                  <GameIcon
                    kind="item"
                    id={compNorm}
                    name={compName}
                    size="sm"
                    owned={compOwned}
                    ringClass={compOwned ? "border-emerald-500/80" : "border-carnival-border"}
                    title={`${compName}${compOwned ? " (possui)" : ""}`}
                    onClick={
                      !effective.gsiFresh
                        ? () => toggleManualInventoryItem(compNorm)
                        : undefined
                    }
                  />
                </div>
              );
            })}
            {selectedAntique.recipe_cost != null && selectedAntique.recipe_cost > 0 && (
              <>
                <span className="text-[9px] text-carnival-muted">+</span>
                <span className="rounded border border-carnival-border bg-carnival-panel px-1.5 py-0.5 font-mono text-[9px] text-carnival-gold">
                  {selectedAntique.recipe_cost}g
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
