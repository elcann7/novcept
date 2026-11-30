// halftone: a picture turned into a grid of dots. the dot's size follows the cell's
// brightness, its color is the cell's own color (pushed a little deeper).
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
export const MIX_GRID: GridSpec = { cols: 26, rows: 26 };
/** the Dalga card (about 358 x 200) */
export const WAVE_GRID: GridSpec = { cols: 40, rows: 22 };

/** pixels sampled per cell side before averaging (cleaner than a single tap) */
export const OVERSAMPLE = 3;

/** the sources that make a cover: a 2x2 mosaic of 4, else the first one */
export function coverSources(covers: string[]): string[] {
  const list = covers.filter(Boolean).map(normalizeCover);
  return list.length >= 4 ? list.slice(0, 4) : list.slice(0, 1);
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

/** deeper, not louder: pull channels away from their gray by a third, keep them off the extremes */
function deepen(r: number, g: number, b: number): [number, number, number] {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const k = 1.32;
  const c = (v: number) => Math.max(0, Math.min(236, y + (v - y) * k));
  return [c(r), c(g), c(b)];
}

/** keep very dark colors readable as dots on the dark ground */
function lift(r: number, g: number, b: number): [number, number, number] {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const add = Math.max(0, 70 - y) * 0.7;
  return [r + add, g + add, b + add];
}

/** the dots of a cell grid. radius follows brightness; every cell gets one */
export function dotsOf({ cols, rows, hex }: Cells): Dot[] {
  const dots: Dot[] = [];
  for (let i = 0; i < cols * rows; i++) {
    const r = parseInt(hex.slice(i * 6, i * 6 + 2), 16);
    const g = parseInt(hex.slice(i * 6 + 2, i * 6 + 4), 16);
    const b = parseInt(hex.slice(i * 6 + 4, i * 6 + 6), 16);
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // dark cells keep a small dot (a print never goes blank), bright ones fill the cell
    const size = Math.min(1, 0.2 + Math.pow(lum, 0.75) * 0.92);
    const [dr, dg, db] = lift(...deepen(r, g, b));
    dots.push({
      x: (i % cols) + 0.5,
      y: Math.floor(i / cols) + 0.5,
      r: size,
      color: `#${hex2(dr)}${hex2(dg)}${hex2(db)}`,
    });
  }
  return dots;
}

// ------------------------------------------------------------------ cache --

type Stamped = Cells & { stamp: string };
const memory = new Map<string, Stamped>();
const keyOf = (id: string) => `halftone.v1.${id}`;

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

/** dots for the Dalga field; sizes fade in from the left so the text sits on quiet dots */
export function waveDots(cells: Cells): WaveDot[] {
  return dotsOf(cells).map((dot) => {
    const u = dot.x / cells.cols;
    const v = dot.y / cells.rows;
    const edge = Math.max(0, Math.min(1, (u - 0.2) / 0.55));
    const fade = 0.06 + 0.94 * edge * edge * (3 - 2 * edge);
    return { ...dot, r: dot.r * fade, phase: u * 5.2 + v * 3.1 };
  });
}

/** a dot's size factor at time t (0..1 loops seamlessly): a gentle traveling ripple */
export const waveScale = (phase: number, t: number) => 0.78 + 0.22 * Math.sin(t * Math.PI * 2 - phase);
