// halftone: a picture turned into a grid of dots, printed as a duotone: one hue taken
// from the picture, every dot drawn in it. a cell's brightness sets the dot's size and
// lightness (dark = small and dim, bright = large and light).
// sampling the picture is platform code (sample.ts skia / sample.web.ts canvas);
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

export interface Dot {
  /** cell units: 0..cols / 0..rows */
  x: number;
  y: number;
  /** 0..1 of a full dot (half a cell), already by brightness */
  r: number;
  color: string;
}

/** the mix cover: a square */
export const MIX_GRID: GridSpec = { cols: 32, rows: 32 };
/** the 56 px quick-grid tiles: a coarser grid so the dots stay readable */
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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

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

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${hex2((r + m) * 255)}${hex2((g + m) * 255)}${hex2((b + m) * 255)}`;
}

const channel = (hex: string, i: number, k: number) => parseInt(hex.slice(i * 6 + k * 2, i * 6 + k * 2 + 2), 16);

/**
 * the picture's one hue: the dominant hue among its most saturated cells, then the average
 * of those cells (averaging opposite hues would give mud). a gray picture stays nearly gray.
 */
export function toneOf({ cols, rows, hex }: Cells): { h: number; s: number } {
  const n = cols * rows;
  const cells: { r: number; g: number; b: number; h: number; w: number }[] = [];
  for (let i = 0; i < n; i++) {
    const r = channel(hex, i, 0);
    const g = channel(hex, i, 1);
    const b = channel(hex, i, 2);
    const [h, s, l] = rgbToHsl(r, g, b);
    // washed-out near-black / near-white cells carry no real hue
    cells.push({ r, g, b, h, w: s * (1 - Math.abs(2 * l - 1)) });
  }
  cells.sort((a, b) => b.w - a.w);
  const top = cells.slice(0, Math.max(1, Math.round(n * 0.2)));
  const bins = new Array<number>(12).fill(0);
  for (const c of top) bins[Math.floor(c.h / 30) % 12]! += c.w;
  let best = 0;
  for (let i = 0; i < 12; i++) {
    const score = bins[i]! + 0.5 * (bins[(i + 11) % 12]! + bins[(i + 1) % 12]!);
    if (score > bins[best]! + 0.5 * (bins[(best + 11) % 12]! + bins[(best + 1) % 12]!)) best = i;
  }
  const mid = best * 30 + 15;
  const near = top.filter((c) => Math.abs(((c.h - mid + 540) % 360) - 180) <= 45);
  const pool = near.length ? near : top;
  let r = 0;
  let g = 0;
  let b = 0;
  for (const c of pool) {
    r += c.r;
    g += c.g;
    b += c.b;
  }
  const [h, s] = rgbToHsl(r / pool.length, g / pool.length, b / pool.length);
  // restrained: never neon, but a coloured picture keeps a visible tint
  const colourful = top[0]!.w > 0.12;
  return { h, s: colourful ? Math.max(0.3, Math.min(0.55, s * 0.9)) : Math.min(0.1, s) };
}

/** the dots of a cell grid. radius and lightness follow brightness; every cell gets one */
export function dotsOf(cells: Cells): Dot[] {
  const { cols, rows, hex } = cells;
  const { h, s } = toneOf(cells);
  const dots: Dot[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const r = channel(hex, i, 0);
    const g = channel(hex, i, 1);
    const b = channel(hex, i, 2);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // dark cells keep a small dot (a print never goes blank), bright ones fill the cell
    const size = Math.min(1, 0.2 + Math.pow(lum, 0.75) * 0.92);
    dots.push({
      x: (i % cols) + 0.5,
      y: Math.floor(i / cols) + 0.5,
      r: size,
      color: hslToHex(h, s, clamp01(0.3 + Math.pow(lum, 0.8) * 0.52)),
    });
  }
  return dots;
}

// ------------------------------------------------------------------ cache --

type Stamped = Cells & { stamp: string };
const memory = new Map<string, Stamped>();
const keyOf = (id: string) => `halftone.v2.${id}`;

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

// ----------------------------------------------------------------- wave --

export interface WaveDot extends Dot {
  /** ripple phase in radians */
  phase: number;
}

const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** dots for the Dalga field; the left half (text and buttons) is empty, full by ~76% */
export function waveDots(cells: Cells): WaveDot[] {
  const out: WaveDot[] = [];
  for (const dot of dotsOf(cells)) {
    const u = dot.x / cells.cols;
    const v = dot.y / cells.rows;
    const r = dot.r * smoothstep(0.52, 0.76, u);
    if (r > 0.01) out.push({ ...dot, r, phase: u * 5.2 + v * 3.1 });
  }
  return out;
}

/** a dot's size factor at time t (0..1 loops seamlessly): a gentle traveling ripple */
export const waveScale = (phase: number, t: number) => 0.78 + 0.22 * Math.sin(t * Math.PI * 2 - phase);
