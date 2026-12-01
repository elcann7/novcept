// rings: a picture turned into concentric "ripple" covers (Novcept's motif, like vinyl grooves).
// the picture is sampled into a small colour grid (sample.ts skia / sample.web.ts canvas); a radial
// profile of that grid colours rings of rhythmically varying width around a deterministic centre.
// everything here is shared and pure.
import { readJson, writeJson } from "../store/storage";

export interface GridSpec {
  cols: number;
  rows: number;
}

/** a sampled picture: one rgb hex (6 chars) per cell, row by row */
export interface Cells extends GridSpec {
  hex: string;
}

/** the mix cover: a square */
export const MIX_GRID: GridSpec = { cols: 32, rows: 32 };
/** small covers (<= 72 px): a coarser grid, fewer and bolder rings */
export const MIX_GRID_SMALL: GridSpec = { cols: 14, rows: 14 };
/** the Dalga card (about 358 x 200) */
export const WAVE_GRID: GridSpec = { cols: 40, rows: 22 };

/** pixels sampled per cell side before averaging (cleaner than a single tap) */
export const OVERSAMPLE = 3;

/** the one picture that makes a cover: the first one, so the print has a single subject */
export function coverSources(covers: string[]): string[] {
  const first = covers.find(Boolean);
  return first ? [normalizeCover(first)] : [];
}

/** ask google hosts for a small square, youtube for the 4:3 frame that always exists */
export function normalizeCover(uri: string): string {
  if (/googleusercontent|ggpht/.test(uri)) return uri.replace(/=w\d+-h\d+[^&]*$/, "=w160-h160-l90-rj");
  return uri.replace(/\/(hq720|sddefault|maxresdefault|mqdefault)\.jpg.*$/, "/hqdefault.jpg");
}

/** video thumbnails are 4:3 frames with letterbox bars: only the middle 3/4 is picture */
export const isVideoThumb = (uri: string) => /ytimg\.com/.test(uri);

/** the part of a w x h picture to sample so it fills an aspect ratio (centered cover crop) */
export function cropRect(uri: string, w: number, h: number, aspect: number) {
  let by = 0;
  let bh = h;
  if (isVideoThumb(uri)) {
    by = h * 0.125;
    bh = h * 0.75;
  }
  let sw = w;
  let sh = w / aspect;
  if (sh > bh) {
    sh = bh;
    sw = bh * aspect;
  }
  return { sx: (w - sw) / 2, sy: by + (bh - sh) / 2, sw, sh };
}

const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

/** rgba pixels (cols*S x rows*S) -> one averaged rgb hex per cell */
export function averageCells(rgba: ArrayLike<number>, { cols, rows }: GridSpec): string {
  const s = OVERSAMPLE;
  const width = cols * s;
  let out = "";
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let py = 0; py < s; py++) {
        for (let px = 0; px < s; px++) {
          const i = ((cy * s + py) * width + cx * s + px) * 4;
          r += rgba[i]!;
          g += rgba[i + 1]!;
          b += rgba[i + 2]!;
        }
      }
      const n = s * s;
      out += hex2(r / n) + hex2(g / n) + hex2(b / n);
    }
  }
  return out;
}

// ---------------------------------------------------------------- rings --

export interface Ring {
  /** px radii around the centre; the first ring starts at 0 (a disc) */
  r0: number;
  r1: number;
  color: string;
}

export interface RingCover {
  cx: number;
  cy: number;
  /** the dark groove between neighbouring rings, px */
  gap: number;
  rings: Ring[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** small deterministic generator (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

const toHex = (rgb: [number, number, number]) => `#${hex2(rgb[0])}${hex2(rgb[1])}${hex2(rgb[2])}`;
const channel = (hex: string, i: number, k: number) => parseInt(hex.slice(i * 6 + k * 2, i * 6 + k * 2 + 2), 16);

type Rgb = [number, number, number];

const BG: Rgb = [18, 18, 18];

/**
 * the picture as colours along a radius: cells inside a half-plane sector (a seeded direction)
 * are averaged per distance band from the picture's centre, weighted towards saturated cells so
 * the result does not turn to mud. the spread of lightness is then opened up (the picture's
 * light falls through the rings) and the outer bands sink a little.
 */
function radialProfile({ cols, rows, hex }: Cells, angle: number): Rgb[] {
  const bins = Math.max(8, Math.round(Math.hypot(cols, rows) / 2));
  const acc = Array.from({ length: bins }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
  const full = Array.from({ length: bins }, () => ({ r: 0, g: 0, b: 0, w: 0 }));
  const half = Math.hypot(cols, rows) / 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let i = 0; i < cols * rows; i++) {
    const x = (i % cols) + 0.5 - cols / 2;
    const y = Math.floor(i / cols) + 0.5 - rows / 2;
    const len = Math.hypot(x, y);
    const bin = Math.min(bins - 1, Math.floor((len / half) * bins));
    const r = channel(hex, i, 0);
    const g = channel(hex, i, 1);
    const b = channel(hex, i, 2);
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const w = 0.08 + chroma * chroma;
    const f = full[bin]!;
    f.r += r * w;
    f.g += g * w;
    f.b += b * w;
    f.w += w;
    // inside the sector (or at the very middle, where every direction meets)
    if (len < 1.2 || (x * dx + y * dy) / len > 0.2) {
      const a = acc[bin]!;
      a.r += r * w;
      a.g += g * w;
      a.b += b * w;
      a.w += w;
    }
  }
  let last: Rgb = [60, 60, 60];
  const raw = acc.map((a, i) => {
    const src = a.w > 0 ? a : full[i]!;
    if (src.w > 0) last = [src.r / src.w, src.g / src.w, src.b / src.w];
    return last;
  });
  const hsl = raw.map((c) => rgbToHsl(c[0], c[1], c[2]));
  let lo = 1;
  let hi = 0;
  for (const [, , l] of hsl) {
    lo = Math.min(lo, l);
    hi = Math.max(hi, l);
  }
  const span = Math.max(0.12, hi - lo);
  return hsl.map(([h, s, l], i) => {
    const stretched = 0.2 + ((l - lo) / span) * 0.62;
    const lightness = lerp(l, stretched, 0.65) * (1 - 0.2 * (i / bins));
    return hslToRgb(h, Math.min(0.7, s * 1.1), Math.max(0.14, Math.min(0.84, lightness)));
  });
}

function profileAt(profile: Rgb[], u: number): Rgb {
  const p = clamp01(u) * (profile.length - 1);
  const i = Math.floor(p);
  const a = profile[i]!;
  const b = profile[Math.min(profile.length - 1, i + 1)]!;
  const t = p - i;
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export interface RingOptions {
  /** fixed centre in 0..1 of the box instead of the id-derived one */
  centre?: [number, number];
  /** outer rings sink into the background from this share of the radius (text sits there) */
  fadeFrom?: number;
  /** the colour outer rings sink into (default: the app background) */
  background?: Rgb;
  /** average ring thickness, px (default follows the size) */
  thickness?: number;
}

/** geometry of one cover: where the ripple started, and its rings from the middle outwards */
export function ringCover(cells: Cells, id: string, w: number, h: number, options: RingOptions = {}): RingCover {
  const next = rng(seedOf(id));
  const angle = next() * Math.PI * 2;
  let cx: number;
  let cy: number;
  if (options.centre) {
    cx = options.centre[0] * w;
    cy = options.centre[1] * h;
  } else {
    // one of the four corners, pushed a little outside or inside the frame
    const corner = Math.floor(next() * 4);
    const ox = lerp(-0.14, 0.26, next());
    const oy = lerp(-0.14, 0.26, next());
    cx = (corner % 2 === 0 ? ox : 1 - ox) * w;
    cy = (corner < 2 ? oy : 1 - oy) * h;
  }
  const maxR = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
  const size = Math.min(w, h);
  const thickness = options.thickness ?? Math.max(6.5, Math.min(15, size * 0.058));
  const count = Math.max(5, Math.round(maxR / thickness));
  const gap = Math.max(1, Math.min(2.6, size * 0.011));

  // widths breathe like a waveform: two slow sines and a little noise
  const f1 = lerp(0.45, 0.8, next());
  const f2 = lerp(1.3, 2.1, next());
  const p1 = next() * 6.28;
  const p2 = next() * 6.28;
  const weights = Array.from({ length: count }, (_, i) => {
    const wave = 0.5 + 0.5 * Math.sin(p1 + i * f1);
    const ripple = 0.5 + 0.5 * Math.sin(p2 + i * f2);
    return 0.22 + 2.1 * Math.pow(wave, 1.4) * (0.4 + 0.6 * ripple) + 0.3 * next();
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const profile = radialProfile(cells, angle);
  const fadeFrom = options.fadeFrom ?? 2;
  const rings: Ring[] = [];
  let r = 0;
  for (let i = 0; i < count; i++) {
    const r1 = i === count - 1 ? maxR + 2 : r + (weights[i]! / total) * maxR;
    const mid = (r + r1) / 2 / maxR;
    let rgb = profileAt(profile, mid);
    if (mid > fadeFrom) {
      const t = clamp01((mid - fadeFrom) / (1 - fadeFrom));
      const k = Math.pow(t, 0.8) * 0.9;
      const bg = options.background ?? BG;
      rgb = [lerp(rgb[0], bg[0], k), lerp(rgb[1], bg[1], k), lerp(rgb[2], bg[2], k)];
    }
    rings.push({ r0: r, r1, color: toHex(rgb) });
    r = r1;
  }
  return { cx, cy, gap, rings };
}

/** a ring drawn as a stroked circle: [radius, stroke width] (the first ring is a filled disc) */
export function ringStroke(ring: Ring, gap: number): [number, number] {
  const inner = ring.r0 > 0 ? ring.r0 + gap / 2 : 0;
  const outer = Math.max(inner + 0.5, ring.r1 - gap / 2);
  return [(inner + outer) / 2, outer - inner];
}


// ------------------------------------------------------------------ cache --

type Stamped = Cells & { stamp: string };
const memory = new Map<string, Stamped>();
const keyOf = (id: string) => `rings.v1.${id}`;

const hash = (text: string) => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
};
const stampOf = (sources: string[], spec: GridSpec) => `${hash(sources.join("|"))}:${spec.cols}x${spec.rows}`;

/** the saved grid for this id, if it was made from exactly these sources (memory, then kv) */
export function cachedCells(id: string, sources: string[], spec: GridSpec): Cells | null {
  const stamp = stampOf(sources, spec);
  const mem = memory.get(id);
  if (mem && mem.stamp === stamp) return mem;
  const saved = readJson<{ stamp: string; hex: string } | null>(keyOf(id), null);
  if (saved && saved.stamp === stamp && saved.hex.length === spec.cols * spec.rows * 6) {
    const cells = { ...spec, hex: saved.hex, stamp };
    memory.set(id, cells);
    return cells;
  }
  return null;
}

export function saveCells(id: string, sources: string[], spec: GridSpec, hex: string): Cells {
  const stamp = stampOf(sources, spec);
  writeJson(keyOf(id), { stamp, hex });
  const cells = { ...spec, hex, stamp };
  memory.set(id, cells);
  return cells;
}

