export const VALVE_CDN_BASE =
  "https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react";

const HERO_CDN_SLUGS: Record<string, string | null> = {
  bex_and_bogg: null,
  largo: null,
  timbersaw: "shredder",
  windranger: "windrunner",
};

const ITEM_CDN_SLUGS: Record<string, string | null> = {
  vladmirs_offering: "vladmir",
  daedalus: "greater_crit",
  aghanims_scepter: "ultimate_scepter",
  assault_cuirass: "assault",
  khanda: "angels_demise",
  perseverance: "pers",
  crystalys: "lesser_crit",
  eaglesong: "eagle",
  sacred_relic: "relic",
  sages_mask: "sobi_mask",
  mantle_of_intelligence: "mantle",
  pipe_of_insight: "pipe",
  boots_of_speed: "boots",
  morbid_mask: "lifesteal",
  gloves_of_haste: "gloves",
  band_of_elvenskin: "boots_of_elves",
  robe_of_the_magi: "robe",
  // Confirmados ausentes no CDN oficial da Valve — usam monograma estilizado sem 404
  arcanists_armor: null,
  vermillion_robe: null,
  fairys_trinket: null,
  devils_will: null,
  book_of_the_dead: null,
};

export function getHeroIconUrl(heroId: string): string | null {
  const key = heroId.trim().toLowerCase();
  if (key in HERO_CDN_SLUGS) {
    const slug = HERO_CDN_SLUGS[key];
    return slug ? `${VALVE_CDN_BASE}/heroes/${slug}.png` : null;
  }
  return `${VALVE_CDN_BASE}/heroes/${key}.png`;
}

export function getItemIconUrl(itemId: string): string | null {
  const key = itemId.trim().toLowerCase().replace(/^item_/, "").replace(/^dc_/, "");
  if (key in ITEM_CDN_SLUGS) {
    const slug = ITEM_CDN_SLUGS[key];
    return slug ? `${VALVE_CDN_BASE}/items/${slug}.png` : null;
  }
  return `${VALVE_CDN_BASE}/items/${key}.png`;
}

export function getMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
