import {
  Compass,
  ShoppingBag,
  Grid3X3,
  Skull,
  Settings,
  ShieldCheck,
  Ghost,
  MousePointerClick,
  Camera,
} from "lucide-react";
import { useOverlayStore, type ActiveTab } from "@/store/useOverlayStore";
import { toggleClickThrough } from "@/lib/tauri";

interface HudShellProps {
  children: React.ReactNode;
  onTriggerVision?: () => void;
}

const TABS: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "advisor", label: "Run", icon: Compass },
  { id: "shop", label: "Loja", icon: ShoppingBag },
  { id: "exchange", label: "8×8", icon: Grid3X3 },
  { id: "boss", label: "Chefe", icon: Skull },
  { id: "settings", label: "Config", icon: Settings },
];

export function HudShell({ children, onTriggerVision }: HudShellProps) {
  const { activeTab, setActiveTab, windowState, setWindowState, config, gsi } =
    useOverlayStore();

  const handleToggleMode = async () => {
    const next = await toggleClickThrough();
    setWindowState(next);
  };

  return (
    <div
      className={`flex h-screen w-full p-1.5 ${
        config.anchor_side === "right" ? "justify-end" : "justify-start"
      }`}
    >
      <div
        style={{ opacity: config.opacity }}
        className="flex h-full w-full max-w-[372px] flex-col rounded-xl border border-carnival-border/90 bg-carnival-bg/95 shadow-2xl backdrop-blur-md"
      >
        {/* Barra superior arrastável + Badge de Modo */}
        <header
          data-tauri-drag-region
          className="flex items-center justify-between gap-1.5 border-b border-carnival-border px-2.5 py-2"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-carnival-emerald" />
            <span className="truncate text-[11px] font-bold tracking-wider text-carnival-gold">
              MoM 7.42
            </span>
            <span
              title={
                gsi.connected && !gsi.stale
                  ? "GSI conectado (fresco)"
                  : gsi.stale
                  ? "GSI expirado — usando fallback manual"
                  : "Modo Manual (GSI offline)"
              }
              className={`h-2 w-2 shrink-0 rounded-full ${
                gsi.connected && !gsi.stale
                  ? "bg-carnival-emerald shadow-[0_0_6px_#22c55e]"
                  : gsi.stale
                  ? "bg-amber-400 shadow-[0_0_6px_#fbbf24]"
                  : "bg-carnival-crimson/80"
              }`}
            />
          </div>

          <div className="flex items-center gap-1">
            {onTriggerVision && (
              <button
                type="button"
                onClick={onTriggerVision}
                title="Capturar tela sob demanda (F8)"
                className="rounded border border-carnival-border bg-carnival-panel px-1.5 py-0.5 text-[10px] font-semibold text-carnival-muted hover:border-carnival-gold hover:text-carnival-gold"
              >
                <span className="flex items-center gap-1">
                  <Camera className="h-2.5 w-2.5" />
                  F8
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleMode}
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-wide transition ${
                windowState.click_through
                  ? "border border-carnival-crimson/60 bg-carnival-crimson/20 text-rose-300"
                  : "border border-carnival-eldritch/60 bg-carnival-eldritch/25 text-purple-200"
              }`}
            >
              {windowState.click_through ? (
                <>
                  <Ghost className="h-2.5 w-2.5" />
                  [COMBATE • CLICK-THROUGH | {config.hotkeys.toggle_mode}]
                </>
              ) : (
                <>
                  <MousePointerClick className="h-2.5 w-2.5" />
                  [INTERATIVO | {config.hotkeys.toggle_mode}]
                </>
              )}
            </button>
          </div>
        </header>

        {/* Navegação das 5 abas contextuais */}
        <nav className="grid grid-cols-5 border-b border-carnival-border bg-carnival-panel/70 px-1 py-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-md py-1 text-[10px] font-semibold transition ${
                  active
                    ? "bg-carnival-eldritch/30 text-carnival-gold border border-carnival-eldritch/50"
                    : "text-carnival-muted hover:text-carnival-text"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Conteúdo rolável da aba ativa */}
        <main className="flex-1 overflow-y-auto p-2.5 text-xs">{children}</main>
      </div>
    </div>
  );
}
