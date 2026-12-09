// Novcept v3.1.2 — Quiet Obsidian design tokens (exact mirror of Novcept-PC index.css)
import type { ThemeSurface } from "../types/music";

export interface SurfacePalette {
  bg: string;
  base: string;
  surface: string;
  elevated: string;
  overlay: string;
  hover: string;
  press: string;
  line: string;
  lineStrong: string;
  text: string;
  text2: string;
  text3: string;
  accent: string;
  ink: string;
  danger: string;
  gutter: string;
}

const COMMON = {
  hover: "rgba(255, 255, 255, 0.055)",
  press: "rgba(255, 255, 255, 0.09)",
  line: "rgba(255, 255, 255, 0.07)",
  lineStrong: "rgba(255, 255, 255, 0.12)",
  text: "#F5F5F7",
  text2: "rgba(245, 245, 247, 0.72)",
  text3: "rgba(245, 245, 247, 0.5)",
  accent: "#F5F5F7",
  ink: "#0B0B0D",
  danger: "#E5484D",
  gutter: "#050506",
};

export const SURFACES: Record<ThemeSurface, SurfacePalette> = {
  obsidian: {
    ...COMMON,
    bg: "#09090B",
    base: "#0C0C0E",
    surface: "#131316",
    elevated: "#18181C",
    overlay: "rgba(20, 20, 23, 0.96)",
  },
  graphite: {
    ...COMMON,
    bg: "#111113",
    base: "#141416",
    surface: "#1A1A1D",
    elevated: "#202024",
    overlay: "rgba(28, 28, 31, 0.96)",
  },
  midnight: {
    ...COMMON,
    bg: "#08090D",
    base: "#0B0C11",
    surface: "#11131A",
    elevated: "#171A22",
    overlay: "rgba(18, 20, 27, 0.96)",
  },
};

export const RADII = {
  sm: 8,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
};

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deepen an "r, g, b" string so white text over it stays readable (≈ WCAG AA). */
export function deepenRgb(rgb: string): string {
  const [r0, g0, b0] = rgb.split(",").map((v) => Number(v.trim()) || 0);
  const grey = (r0 + g0 + b0) / 3;
  const sat = (c: number) => Math.max(0, Math.min(255, grey + (c - grey) * 1.45));
  const [r, g, b] = [sat(r0), sat(g0), sat(b0)];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const k = Math.min(0.76, 62 / Math.max(lum, 1));
  return `${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)}`;
}

/** Deterministic amplitude waveform envelope unique to each track id (matches PC FullscreenPlayer). */
export function waveformForTrack(
  trackId: string,
  bars = 52,
  peak?: { start: number; end: number } | null,
  durationS = 200,
): number[] {
  let seed = hashStr(trackId || "novcept") || 1;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const out: number[] = [];
  let prev = 0.5;
  for (let i = 0; i < bars; i++) {
    const u = i / Math.max(1, bars - 1);
    const env = u < 0.06 ? 0.45 + u * 8 : u > 0.94 ? 0.45 + (1 - u) * 8 : 1;
    const v = prev * 0.55 + rand() * 0.45;
    prev = v;
    let boost = 0;
    if (peak && durationS > 0) {
      const t = u * durationS;
      if (t >= peak.start && t <= peak.end) boost = 0.14;
    }
    out.push(Math.max(22, Math.min(100, Math.round((0.28 + v * 0.62 + boost) * env * 100))));
  }
  return out;
}

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem}`;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3)} KB`;
  return `${bytes} B`;
}
