import { DEFAULT_INK, transformSvg } from "./transform";
import type { Format } from "./transform";
import type { Section, Tile } from "./types";

export type OutFormat = Format | "png";

/** The customization options for a sticker. */
export interface Studio {
  color: number; // -1 = mixed
  style: "filled" | "outlined";
  stroke: number;
  ink: string;
  eyes: number;
  /** A colour typed or picked by the visitor (#RRGGBB). When set it replaces the pack colour. */
  custom?: string | null;
}

export const DEFAULTS: Studio = { color: -1, style: "filled", stroke: 0.5, ink: DEFAULT_INK, eyes: 1, custom: null };

// Packs without a ready-made colour list: which fill is "the" colour of the sticker, and which darker/lighter fills belong to it.
const PACK_TINTS: Record<string, { main: string; shades: string[] } | "body-group"> = {
  emoticons: "body-group",
  dumpling: { main: "#FCE6C6", shades: ["#F1C48C"] },
  mushroom: { main: "#E9524F", shades: ["#D84A4A", "#B8403F", "#8A3234"] },
};

function bodyFill(svg: string): string | null {
  const i = svg.indexOf('<g id="Body">');
  if (i < 0) return null;
  return svg.slice(i).match(/ fill="(#[0-9A-Fa-f]{6})"/)?.[1] ?? null;
}

/** The swatches every pack shows in its Color row. Packs with their own palette use it; the others get this shared set, so every pack has the same controls. */
const SHARED_COLORS = [
  { v: 0, hex: "#FF8552", title: "Coral" },
  { v: 1, hex: "#FFCF40", title: "Lemon" },
  { v: 2, hex: "#62D2A2", title: "Mint" },
  { v: 3, hex: "#5BB8F5", title: "Sky" },
  { v: 4, hex: "#A58BFA", title: "Lavender" },
  { v: 5, hex: "#FF7EB6", title: "Bubblegum" },
  { v: 6, hex: "#A6DD55", title: "Lime" },
];

/** The Color row for a pack: its own colours, or the shared set for packs recoloured through PACK_TINTS. Empty when a pack cannot be recoloured. */
export function packColors(g: { id: string; hasColor: boolean; colors: { v: number; hex: string | null; title: string }[] }) {
  if (g.hasColor) return g.colors;
  if (PACK_TINTS[g.id]) return [{ v: -1, hex: null, title: "Original" }, ...SHARED_COLORS];
  return [];
}

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
function toHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  let h = 0;
  if (d) h = (max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  return [(h + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l];
}
function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min((n + h / 30) % 12 - 3, 9 - (n + h / 30) % 12, 1))));
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** Swap a sticker's main colour for `target`, moving its shades along with it so the shading still reads. */
function retint(svg: string, main: string, shades: string[], target: string) {
  const [, ms, ml] = toHsl(main);
  const [th, ts, tl] = toHsl(target);
  const map = new Map<string, string>([[main.toUpperCase(), target.toUpperCase()]]);
  for (const sh of shades) {
    const [, s, l] = toHsl(sh);
    map.set(sh.toUpperCase(), fromHsl(th, clamp(ms ? ts * (s / ms) : ts), clamp(tl + (l - ml), 0.04, 0.96)));
  }
  let out = svg;
  for (const [from, to] of map) out = out.replace(new RegExp(from.replace("#", "#"), "gi"), to);
  return out;
}

/** One sticker with the current options applied, as SVG text. `i` is its position in its section (mixed colors follow it). */
export function renderTile(t: Tile, i: number, section: Section, st: Studio, inkFrom?: string[], packId?: string, colors?: { v: number; hex: string | null }[]) {
  const { palette, base } = section;
  const outlined = st.style === "outlined";
  const hex = st.custom && base ? st.custom : palette.length && base ? (st.color === -1 ? palette[i % palette.length] : palette[Math.min(st.color, palette.length - 1)]) : undefined;
  let src = outlined && t.alt ? t.alt : t.svg;
  // Packs without a palette of their own: a swatch or a typed colour replaces the sticker's main colour
  const tint = st.custom ?? (!base && st.color >= 0 ? colors?.find((c) => c.v === st.color)?.hex : null);
  if (tint && !base && packId) {
    const cfg = PACK_TINTS[packId];
    const main = cfg === "body-group" ? bodyFill(src) : cfg?.main;
    if (main) src = retint(src, main, cfg && cfg !== "body-group" ? cfg.shades : [], tint);
  }
  return transformSvg(src, { from: base || undefined, to: hex, outlined, stroke: st.stroke, ink: st.ink, eyes: st.eyes, inkFrom });
}
