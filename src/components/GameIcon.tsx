import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { getHeroIconUrl, getItemIconUrl, getMonogram } from "@/lib/icons";

interface GameIconProps {
  kind: "hero" | "item" | "souvenir";
  id: string;
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
  owned?: boolean;
  costGold?: number | null;
  badgeText?: string | null;
  badgeClass?: string;
  ringClass?: string;
  dimmed?: boolean;
  onClick?: () => void;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<GameIconProps["size"]>, string> = {
  xs: "h-6 w-6 text-[8px]",
  sm: "h-8 w-8 text-[9px]",
  md: "h-10 w-10 text-[10px]",
  lg: "h-12 w-12 text-[11px]",
};

const HERO_SIZE_CLASSES: Record<NonNullable<GameIconProps["size"]>, string> = {
  xs: "h-6 w-10 text-[8px]",
  sm: "h-7 w-12 text-[9px]",
  md: "h-8 w-14 text-[10px]",
  lg: "h-10 w-16 text-[11px]",
};

export function GameIcon({
  kind,
  id,
  name,
  size = "md",
  owned = false,
  costGold = null,
  badgeText = null,
  badgeClass = "bg-carnival-gold text-carnival-bg",
  ringClass = "border-carnival-border/90",
  dimmed = false,
  onClick,
  title,
}: GameIconProps) {
  const url =
    kind === "hero"
      ? getHeroIconUrl(id)
      : kind === "item"
      ? getItemIconUrl(id)
      : null;

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const dimCls = kind === "hero" ? HERO_SIZE_CLASSES[size] : SIZE_CLASSES[size];
  const fallbackBg =
    kind === "souvenir"
      ? "bg-gradient-to-br from-purple-900/90 to-slate-900 text-carnival-gold"
      : "bg-gradient-to-br from-slate-800 to-carnival-bg text-carnival-text";

  const interactiveCls = onClick
    ? "cursor-pointer transition hover:scale-[1.04] hover:border-carnival-gold focus:outline-none focus:ring-1 focus:ring-carnival-gold"
    : "";

  const content = (
    <div
      className={`relative shrink-0 overflow-hidden rounded-md border ${dimCls} ${ringClass} ${fallbackBg} ${
        dimmed ? "opacity-45 grayscale-[35%]" : ""
      } ${interactiveCls} flex items-center justify-center`}
      title={title ?? name}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-mono font-bold tracking-tight">
          {getMonogram(name)}
        </span>
      )}

      {owned && (
        <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow">
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      )}

      {badgeText && (
        <span
          className={`absolute left-0.5 top-0.5 rounded px-0.5 text-[7.5px] font-extrabold leading-tight shadow ${badgeClass}`}
        >
          {badgeText}
        </span>
      )}

      {costGold != null && (
        <span className="absolute bottom-0 inset-x-0 bg-black/75 text-center font-mono text-[8px] font-semibold leading-tight text-carnival-gold">
          {costGold >= 1000 ? `${(costGold / 1000).toFixed(1)}k` : `${costGold}`}
        </span>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="appearance-none bg-transparent p-0 focus:outline-none"
        aria-label={title ?? name}
      >
        {content}
      </button>
    );
  }

  return content;
}
