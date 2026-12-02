import { useEffect, useState } from "react";
import { Platform, useWindowDimensions } from "react-native";
import { create } from "zustand";
import { readJson, writeJson } from "../../store/storage";
import { tr } from "../../i18n";

// the pc layout: a panelled app window (top bar, library, page, now playing, player bar).
// only on web and only when the window is wide.
export const SIDEBAR_W = 0;
export const TOP_H = 54;
export const BAR_H = 84;
export const GAP = 0;
export const LIB_W = 288;
export const LIB_COLLAPSED_W = 76;
export const RIGHT_W = 340;
export const RIGHT_MIN_WINDOW = 1200;
export const DESKTOP_MIN = 820;

export function useDesktop() {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= DESKTOP_MIN;
}

/** routes drawn on top of the page below them; the shell keeps showing the page's own state */
export const OVERLAY_ROUTES = new Set(["/effects", "/track-menu", "/add-to-playlist", "/menu", "/edit-profile"]);

/** set by the shell: the full-screen player is open (no panels / bar under it) */
export const desktopFlags = { onPlayerPage: false };

export const usePanels = create<{
  rightOpen: boolean;
  libCollapsed: boolean;
  toggleRight: () => void;
  setRight: (on: boolean) => void;
  toggleLib: () => void;
}>((set) => ({
  rightOpen: false,
  libCollapsed: false,
  toggleRight: () => set((s) => ({ rightOpen: !s.rightOpen })),
  setRight: (on) => set({ rightOpen: on }),
  toggleLib: () => set((s) => ({ libCollapsed: !s.libCollapsed })),
}));

/** what the search pill in the top bar holds; the search page reads it */
export const useDeskSearch = create<{ query: string; setQuery: (q: string) => void }>((set) => ({
  query: "",
  setQuery: (query) => set({ query }),
}));

/** the artwork the current page is about (playlist / mix / album cover); the shell tints the page top with it */
export const usePageArt = create<{ uri?: string; set: (uri?: string) => void }>((set) => ({
  uri: undefined,
  set: (uri) => set({ uri }),
}));

export function usePageArtwork(uri?: string) {
  useEffect(() => {
    usePageArt.getState().set(uri);
    return () => usePageArt.getState().set(undefined);
  }, [uri]);
}

// --- cover colour: the average of the artwork, weighted towards saturated pixels ---
const colorCache = new Map<string, [number, number, number] | null>();

function sample(uri: string): Promise<[number, number, number] | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") return resolve(null);
    const img = new (globalThis as any).Image() as HTMLImageElement;
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        // 4:3 video thumbnails carry black bars above and below the picture
        const letterboxed = /ytimg\.com/.test(uri) && w / h < 1.5;
        if (letterboxed) ctx.drawImage(img, 0, h * 0.12, w, h * 0.76, 0, 0, 16, 16);
        else ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const max = Math.max(data[i], data[i + 1], data[i + 2]);
          const min = Math.min(data[i], data[i + 1], data[i + 2]);
          const weight = 0.15 + (max - min) / 255 + (max > 30 ? 0.1 : 0);
          r += data[i] * weight;
          g += data[i + 1] * weight;
          b += data[i + 2] * weight;
          total += weight;
        }
        resolve([r / total, g / total, b / total]);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = uri;
  });
}

/** [r,g,b] of the artwork, null while loading or if it can't be read */
export function useCoverColor(uri?: string): [number, number, number] | null {
  const [color, setColor] = useState<[number, number, number] | null>(uri ? (colorCache.get(uri) ?? null) : null);
  useEffect(() => {
    if (!uri) return setColor(null);
    if (colorCache.has(uri)) return setColor(colorCache.get(uri) ?? null);
    let alive = true;
    void sample(uri.replace("/hq720.jpg", "/hqdefault.jpg")).then((c) => {
      colorCache.set(uri, c);
      if (alive) setColor(c);
    });
    return () => {
      alive = false;
    };
  }, [uri]);
  return color;
}

/** the colour scaled towards black, as css */
export const shade = (c: [number, number, number] | null, k: number, alpha = 1) => {
  const [r, g, b] = c ?? [60, 60, 70];
  return `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},${alpha})`;
};

/** the pc player bar's volume (0..1) and mute; the web engine applies it (see EchoAudioModule.web.ts) */
const VOLUME_KEY = "desk.volume";
const savedVolume = readJson<{ volume: number; muted: boolean }>(VOLUME_KEY, { volume: 1, muted: false });
export const useVolume = create<{
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}>((set, get) => ({
  volume: Math.max(0, Math.min(1, savedVolume.volume)),
  muted: savedVolume.muted,
  setVolume: (volume) => {
    set({ volume, muted: false });
    writeJson(VOLUME_KEY, { volume, muted: false });
  },
  toggleMute: () => {
    const muted = !get().muted;
    set({ muted });
    writeJson(VOLUME_KEY, { volume: get().volume, muted });
  },
}));

/** a greeting for the home page */
export function greeting(date = new Date()) {
  const h = date.getHours();
  if (h < 5) return tr("greeting.night");
  if (h < 12) return tr("greeting.morning");
  if (h < 18) return tr("greeting.afternoon");
  return tr("greeting.evening");
}
