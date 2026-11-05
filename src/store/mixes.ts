import { create } from "zustand";
import { buildMixes, type Mix } from "../services/mixes";
import { useLibrary } from "./library";
import { readJson, writeJson } from "./storage";

const KEY = "mixes.v1";
const today = () => new Date().toISOString().slice(0, 10);

interface MixesState {
  mixes: Mix[];
  day: string;
  loading: boolean;
  refresh: (force?: boolean) => Promise<void>;
  byId: (id: string) => Mix | undefined;
}

const saved = readJson<{ day: string; mixes: Mix[] }>(KEY, { day: "", mixes: [] });

// made-for-you mixes, rebuilt once a day (or on pull to refresh)
export const useMixes = create<MixesState>((set, get) => ({
  mixes: saved.mixes,
  day: saved.day,
  loading: false,
  byId: (id) => get().mixes.find((mix) => mix.id === id),
  refresh: async (force = false) => {
    if (get().loading) return;
    if (!force && get().day === today() && get().mixes.length) return;
    set({ loading: true });
    try {
      const { recent, liked } = useLibrary.getState();
      const mixes = await buildMixes(recent, liked);
      if (mixes.length) {
        writeJson(KEY, { day: today(), mixes });
        set({ mixes, day: today() });
      }
    } finally {
      set({ loading: false });
    }
  },
}));
