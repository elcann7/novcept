import { create } from "zustand";
import { buildMixes, mixSeeds, type Mix } from "../services/mixes";
import { wantedBy, withPicks } from "../services/taste";
import { useLibrary } from "./library";
import { usePicks } from "./picks";
import { readJson, writeJson } from "./storage";

// v4: a mix keeps its artist names, not a title (the title is made per language at render time)
const KEY = "mixes.v4";
const today = () => new Date().toISOString().slice(0, 10);

interface MixesState {
  mixes: Mix[];
  day: string;
  /** which artists the saved mixes were made from */
  seeds: string;
  loading: boolean;
  refresh: (force?: boolean) => Promise<void>;
  clear: () => void;
  byId: (id: string) => Mix | undefined;
}

let builtAtVersion = 0;
let builtAt = Date.now();

const saved = readJson<{ day: string; seeds: string; mixes: Mix[] }>(KEY, { day: "", seeds: "", mixes: [] });

// rebuilt once a day, when a new artist earns a mix, or on pull to refresh
export const useMixes = create<MixesState>((set, get) => ({
  mixes: saved.mixes,
  day: saved.day,
  seeds: saved.seeds ?? "",
  loading: false,
  byId: (id) => get().mixes.find((mix) => mix.id === id),
  clear: () => {
    writeJson(KEY, { day: "", seeds: "", mixes: [] });
    set({ mixes: [], day: "", seeds: "" });
  },
  refresh: async (force = false) => {
    if (get().loading) return;
    const taste = useLibrary.getState();
    const { liked } = taste;
    const artistPlays = withPicks(taste.artistPlays, usePicks.getState().picks);
    // a dislike leaves the mixes at once
    const wanted = wantedBy(taste);
    if (get().mixes.some((mix) => mix.tracks.some((track) => !wanted(track))))
      set({ mixes: get().mixes.map((mix) => ({ ...mix, tracks: mix.tracks.filter(wanted) })) });
    const seeds = mixSeeds(artistPlays, liked, taste);
    const signature = seeds.map((seed) => seed.name).sort().join("|");
    if (!seeds.length) {
      if (get().mixes.length) get().clear();
      return;
    }
    // they follow your listening: new favourite artists at once, otherwise after a
    // few listens / skips / likes (at most every 10 minutes), and every new day
    const moved = taste.tasteVersion - builtAtVersion >= 4 && Date.now() - builtAt > 10 * 60 * 1000;
    if (!force && get().day === today() && get().seeds === signature && get().mixes.length && !moved) return;
    set({ loading: true });
    builtAtVersion = taste.tasteVersion;
    builtAt = Date.now();
    try {
      const mixes = await buildMixes(seeds, taste);
      if (mixes.length) {
        writeJson(KEY, { day: today(), seeds: signature, mixes });
        set({ mixes, day: today(), seeds: signature });
      }
    } finally {
      set({ loading: false });
    }
  },
}));

// every taste signal re-checks the mixes (refresh decides whether to rebuild)
useLibrary.subscribe((state, prev) => {
  if (state.tasteVersion !== prev.tasteVersion) void useMixes.getState().refresh();
});
