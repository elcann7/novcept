import { create } from "zustand";
import { buildForYou, tasteSeeds } from "../services/forYou";
import type { Track } from "../services/types";
import { useLibrary } from "./library";
import { readJson, writeJson } from "./storage";

const KEY = "forYou.v1";
/** rebuilt when the taste seeds change, but not more often than this */
const MIN_AGE_MS = 20 * 60 * 1000;

interface ForYouState {
  tracks: Track[];
  basis: string;
  at: number;
  loading: boolean;
  refresh: (force?: boolean) => Promise<void>;
  clear: () => void;
}

const saved = readJson<{ tracks: Track[]; basis: string; at: number }>(KEY, { tracks: [], basis: "", at: 0 });

export const useForYou = create<ForYouState>((set, get) => ({
  ...saved,
  loading: false,
  clear: () => {
    writeJson(KEY, { tracks: [], basis: "", at: 0 });
    set({ tracks: [], basis: "", at: 0 });
  },
  refresh: async (force = false) => {
    if (get().loading) return;
    const { artistPlays, recent, liked, skips } = useLibrary.getState();
    const seeds = tasteSeeds(artistPlays, recent, liked, skips);
    if (!seeds.length) {
      if (get().tracks.length) get().clear();
      return;
    }
    const basis = seeds.map((seed) => seed.id).join("|");
    const fresh = Date.now() - get().at < MIN_AGE_MS;
    if (!force && get().tracks.length && (basis === get().basis || fresh)) return;
    set({ loading: true });
    try {
      const tracks = await buildForYou(seeds, recent, artistPlays, skips);
      if (tracks.length) {
        const next = { tracks, basis, at: Date.now() };
        writeJson(KEY, next);
        set(next);
      }
    } finally {
      set({ loading: false });
    }
  },
}));

// taste moves with every real listen, like or skip
useLibrary.subscribe((state, prev) => {
  if (state.artistPlays !== prev.artistPlays || state.liked !== prev.liked || state.skips !== prev.skips)
    void useForYou.getState().refresh();
});
