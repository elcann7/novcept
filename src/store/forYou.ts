import { create } from "zustand";
import { buildForYou, tasteSeeds } from "../services/forYou";
import { wantedBy, withPicks } from "../services/taste";
import type { Track } from "../services/types";
import { useLibrary } from "./library";
import { usePicks } from "./picks";
import { readJson, writeJson } from "./storage";

const KEY = "forYou.v1";
/** rebuilt when the taste seeds change, but not more often than this */
const MIN_AGE_MS = 5 * 60 * 1000;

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
    const taste = useLibrary.getState();
    const { recent, liked } = taste;
    const artistPlays = withPicks(taste.artistPlays, usePicks.getState().picks);
    // a dislike takes its song out right away, no rebuild needed
    const wanted = wantedBy(taste);
    if (get().tracks.some((track) => !wanted(track))) set({ tracks: get().tracks.filter(wanted) });
    const seeds = tasteSeeds(artistPlays, recent, liked, taste);
    if (!seeds.length) {
      if (get().tracks.length) get().clear();
      return;
    }
    const basis = seeds.map((seed) => seed.id).join("|");
    const fresh = Date.now() - get().at < MIN_AGE_MS;
    if (!force && get().tracks.length && (basis === get().basis || fresh)) return;
    set({ loading: true });
    try {
      const tracks = await buildForYou(seeds, recent, taste);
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
  if (state.tasteVersion !== prev.tasteVersion) void useForYou.getState().refresh();
});
