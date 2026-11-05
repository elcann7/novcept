import { create } from "zustand";
import { buildMixes, mixSeeds, type Mix } from "../services/mixes";
import { useLibrary } from "./library";
import { readJson, writeJson } from "./storage";

// v2: mixes come only from real listens (v1 had starter mixes for empty histories)
const KEY = "mixes.v2";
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
    const { artistPlays, liked } = useLibrary.getState();
    const seeds = mixSeeds(artistPlays, liked);
    const signature = seeds.map((seed) => seed.name).sort().join("|");
    if (!seeds.length) {
      if (get().mixes.length) get().clear();
      return;
    }
    if (!force && get().day === today() && get().seeds === signature && get().mixes.length) return;
    set({ loading: true });
    try {
      const mixes = await buildMixes(seeds);
      if (mixes.length) {
        writeJson(KEY, { day: today(), seeds: signature, mixes });
        set({ mixes, day: today(), seeds: signature });
      }
    } finally {
      set({ loading: false });
    }
  },
}));

// a new favourite artist shows up in the mixes without waiting for tomorrow
let lastSignature = "";
useLibrary.subscribe((state, prev) => {
  if (state.artistPlays === prev.artistPlays && state.liked === prev.liked) return;
  const signature = mixSeeds(state.artistPlays, state.liked).map((seed) => seed.name).sort().join("|");
  if (signature === lastSignature) return;
  lastSignature = signature;
  if (signature !== useMixes.getState().seeds) void useMixes.getState().refresh();
});
