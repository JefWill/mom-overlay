import { useEffect, useState } from "react";
import { FolderCog, Radio, Sliders, Crosshair, RotateCcw } from "lucide-react";
import {
  autoDetectDotaPath,
  fetchGsiDebugPayload,
  fetchTemplatesDiagnostics,
  installGsiCfg,
  persistAppConfig,
  syncVisionRois,
} from "@/lib/tauri";
import type { GsiInstallResult } from "@/types/gsi";
import { DEFAULT_ROIS, useOverlayStore, type RoiBox } from "@/store/useOverlayStore";

export function SettingsCalibrationTab() {
  const {
    config,
    setConfig,
    gsi,
    rois,
    updateRoi,
    resetRois,
    templatesDiagnostics,
    setTemplatesDiagnostics,
  } = useOverlayStore();
  const [dotaPath, setDotaPath] = useState(config.dota_path ?? "");
  const [installResult, setInstallResult] = useState<GsiInstallResult | null>(null);
  const [showDebugJson, setShowDebugJson] = useState(false);
  const [debugJson, setDebugJson] = useState<string | null>(null);
  const [copiedDebug, setCopiedDebug] = useState(false);

  useEffect(() => {
    if (!dotaPath) {
      autoDetectDotaPath().then((found) => {
        if (found) setDotaPath(found);
      });
    }
  }, [dotaPath]);

  useEffect(() => {
    if (!templatesDiagnostics) {
      fetchTemplatesDiagnostics().then((diag) => setTemplatesDiagnostics(diag));
    }
  }, [setTemplatesDiagnostics, templatesDiagnostics]);

  const handleToggleDebugJson = async () => {
    const next = !showDebugJson;
    setShowDebugJson(next);
    if (next) {
      const redacted = await fetchGsiDebugPayload();
      setDebugJson(redacted);
    }
  };

  const handleCopyDebugJson = async () => {
    const redacted = debugJson ?? (await fetchGsiDebugPayload());
    if (!redacted) return;
    setDebugJson(redacted);
    setShowDebugJson(true);
    try {
      await navigator.clipboard.writeText(redacted);
      setCopiedDebug(true);
      setTimeout(() => setCopiedDebug(false), 1800);
    } catch {
      setCopiedDebug(false);
    }
  };

  const handleSaveConfig = async (patch: Partial<typeof config>) => {
    const next = { ...config, ...patch };
    setConfig(next);
    await persistAppConfig(next);
  };

  const handleInstallCfg = async () => {
    const res = await installGsiCfg(dotaPath);
    setInstallResult(res);
  };

  const handleUpdateRoi = (id: string, patch: Partial<Omit<RoiBox, "id" | "label">>) => {
    const nextRois = rois.map((roi) => (roi.id === id ? { ...roi, ...patch } : roi));
    updateRoi(id, patch);
    void syncVisionRois(nextRois);
  };

  const handleResetRois = () => {
    resetRois();
    void syncVisionRois(DEFAULT_ROIS);
  };

  return (
    <div className="space-y-2.5">
      {/* Status GSI ao vivo + Log JSON */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-carnival-text">
            <Radio
              className={`h-3.5 w-3.5 ${
                gsi.connected ? "text-carnival-emerald" : "text-carnival-crimson"
              }`}
            />
            <span>GSI Local (127.0.0.1:{config.gsi_port})</span>
          </div>
          <span
            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
              gsi.connected && !gsi.stale
                ? "bg-emerald-500/20 text-emerald-300"
                : gsi.stale
                ? "bg-amber-500/20 text-amber-300"
                : "bg-rose-500/20 text-rose-300"
            }`}
          >
            {gsi.connected && !gsi.stale
              ? "CONECTADO"
              : gsi.stale
              ? "EXPIRADO"
              : "OFFLINE"}
          </span>
        </div>

        <div className="text-[10px] text-carnival-muted">
          Último pacote: {gsi.last_received_iso ?? "Nenhum recebido ainda"}
        </div>
        {gsi.disconnected_reason && (
          <div className="text-[9.5px] text-amber-300">{gsi.disconnected_reason}</div>
        )}

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleToggleDebugJson}
            className="text-[10px] font-semibold text-carnival-gold hover:underline"
          >
            {showDebugJson
              ? "Ocultar debug GSI (redigido)"
              : "Inspecionar último JSON GSI (redigido)"}
          </button>
          <button
            type="button"
            onClick={handleCopyDebugJson}
            className="rounded border border-carnival-border bg-carnival-bg px-1.5 py-0.5 text-[9.5px] font-semibold text-carnival-text hover:border-carnival-gold hover:text-carnival-gold"
          >
            {copiedDebug ? "Copiado!" : "Copiar JSON"}
          </button>
        </div>

        {showDebugJson && (
          <pre className="max-h-36 overflow-auto rounded bg-carnival-bg p-2 font-mono text-[9.5px] text-emerald-200">
            {debugJson ?? "// Nenhum payload válido recebido do Dota 2 ainda."}
          </pre>
        )}
        <p className="text-[9.5px] text-carnival-muted">
          Último payload in-game é preservado mesmo após voltar ao menu. Alteração de porta
          GSI requer reiniciar o overlay e reinstalar o <code>.cfg</code>. Timeout atual:{" "}
          <strong>{config.gsi_timeout_secs}s</strong>.
        </p>
      </section>

      {/* Diagnóstico de Templates (Bundle Tauri + Override AppData) */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1">
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="font-semibold text-purple-200">Templates Visuais (F8)</span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
              templatesDiagnostics?.ready
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {templatesDiagnostics?.ready
              ? `${templatesDiagnostics.total} CARREGADOS`
              : "0 TEMPLATES"}
          </span>
        </div>
        {templatesDiagnostics && (
          <div className="space-y-0.5 text-[9.5px] text-carnival-muted">
            <div>
              Origem: <code className="text-carnival-text">{templatesDiagnostics.source}</code>
            </div>
            <div>
              Souvenirs: {templatesDiagnostics.by_category.souvenirs} • Antiguidades:{" "}
              {templatesDiagnostics.by_category.antiques} • Itens:{" "}
              {templatesDiagnostics.by_category.items}
            </div>
          </div>
        )}
      </section>

      {/* Instalador Automático do .cfg */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 font-semibold text-carnival-gold">
          <FolderCog className="h-3.5 w-3.5" />
          <span>Instalador GSI (.cfg)</span>
        </div>
        <input
          type="text"
          value={dotaPath}
          onChange={(e) => setDotaPath(e.target.value)}
          placeholder="C:\Program Files (x86)\Steam\steamapps\common\dota 2 beta"
          className="w-full rounded border border-carnival-border bg-carnival-bg px-2 py-1 text-[10.5px] text-carnival-text"
        />
        <button
          type="button"
          onClick={handleInstallCfg}
          className="w-full rounded bg-carnival-eldritch px-2 py-1.5 text-[10.5px] font-semibold text-white hover:bg-purple-500"
        >
          Copiar gamestate_integration_mom_overlay.cfg
        </button>
        <p className="text-[9.5px] text-carnival-muted">
          Adicione <code className="text-carnival-gold">-gamestateintegration</code> nas
          opções de inicialização do Dota 2 na Steam.
        </p>
        {installResult && (
          <div
            className={`rounded border p-1.5 text-[10px] ${
              installResult.success
                ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                : "border-rose-500/40 bg-rose-950/40 text-rose-200"
            }`}
          >
            {installResult.message}
          </div>
        )}
      </section>

      {/* Aparência & Atalhos Globais */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center gap-1.5 font-semibold text-carnival-text">
          <Sliders className="h-3.5 w-3.5 text-carnival-gold" />
          <span>Opacidade, Ancoragem & Atalhos</span>
        </div>

        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="text-carnival-muted">
            Opacidade ({Math.round(config.opacity * 100)}%)
          </span>
          <input
            type="range"
            min={0.55}
            max={1}
            step={0.05}
            value={config.opacity}
            onChange={(e) => handleSaveConfig({ opacity: Number(e.target.value) })}
            className="w-36 accent-carnival-gold"
          />
        </div>

        <div className="flex items-center justify-between text-[10.5px]">
          <span className="text-carnival-muted">Ancoragem na tela</span>
          <div className="flex gap-1">
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => handleSaveConfig({ anchor_side: side })}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                  config.anchor_side === side
                    ? "bg-carnival-gold text-carnival-bg"
                    : "bg-carnival-bg text-carnival-muted"
                }`}
              >
                {side === "left" ? "Esquerda" : "Direita"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 text-[10px]">
          <div className="rounded bg-carnival-bg p-1.5 text-center">
            <div className="text-carnival-muted">Modo</div>
            <div className="font-mono font-bold text-carnival-gold">
              {config.hotkeys.toggle_mode}
            </div>
          </div>
          <div className="rounded bg-carnival-bg p-1.5 text-center">
            <div className="text-carnival-muted">Ocultar</div>
            <div className="font-mono font-bold text-carnival-gold">
              {config.hotkeys.toggle_visibility}
            </div>
          </div>
          <div className="rounded bg-carnival-bg p-1.5 text-center">
            <div className="text-carnival-muted">Visão</div>
            <div className="font-mono font-bold text-carnival-gold">
              {config.hotkeys.capture_vision}
            </div>
          </div>
        </div>
      </section>

      {/* Calibrador Visual de ROIs Normalizadas (0.0 – 1.0) */}
      <section className="rounded-lg border border-carnival-border bg-carnival-panel/90 p-2 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-purple-200">
            <Crosshair className="h-3.5 w-3.5 text-carnival-eldritch" />
            <span>Calibrador de ROIs (F8 • 0.0–1.0)</span>
          </div>
          <button
            type="button"
            onClick={handleResetRois}
            className="flex items-center gap-1 text-[10px] text-carnival-muted hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Padrão
          </button>
        </div>

        {/* Mini mapa 16:9 de visualização das ROIs */}
        <div className="relative aspect-video w-full overflow-hidden rounded border border-carnival-border bg-carnival-bg">
          {rois.map((roi, idx) => (
            <div
              key={roi.id}
              style={{
                left: `${roi.x * 100}%`,
                top: `${roi.y * 100}%`,
                width: `${roi.width * 100}%`,
                height: `${roi.height * 100}%`,
              }}
              className={`absolute rounded border text-[8px] font-bold px-1 ${
                idx === 0
                  ? "border-carnival-gold bg-carnival-gold/15 text-carnival-gold"
                  : idx === 1
                  ? "border-carnival-eldritch bg-carnival-eldritch/15 text-purple-200"
                  : "border-carnival-crimson bg-carnival-crimson/15 text-rose-200"
              }`}
            >
              {roi.id}
            </div>
          ))}
        </div>

        <div className="space-y-1.5">
          {rois.map((roi) => (
            <div
              key={roi.id}
              className="rounded border border-carnival-border/60 bg-carnival-bg/80 p-1.5 text-[10px]"
            >
              <div className="font-semibold text-carnival-text">{roi.label}</div>
              <div className="mt-1 grid grid-cols-4 gap-1 font-mono">
                {(["x", "y", "width", "height"] as const).map((field) => (
                  <label key={field} className="flex flex-col text-[9px] text-carnival-muted">
                    {field.toUpperCase()}
                    <input
                      type="number"
                      min={0}
                      max={1}
                      step={0.02}
                      value={roi[field]}
                      onChange={(e) =>
                        handleUpdateRoi(roi.id, {
                          [field]: Math.max(0, Math.min(1, Number(e.target.value))),
                        })
                      }
                      className="rounded border border-carnival-border bg-carnival-panel px-1 py-0.5 text-[10px] text-carnival-gold"
                    />
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
