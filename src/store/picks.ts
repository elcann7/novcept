// the artists picked on the taste onboarding ("Kimləri dinləyirsən?"): a starting
// taste, so mixes and "for you" exist before there is any listening history
import { create } from "zustand";
import type { Track } from "../services/types";
import { readJson, writeJson } from "./storage";

export interface ArtistPick {
  id: string;
  name: string;
  artwork: string;
  /** one of their top songs: the radio seed of their mix */
  seed?: Track;
  at: number;
}

interface PicksState {
  picks: ArtistPick[];
  /** onboarding finished or skipped: do not ask again on launch */
  done: boolean;
  setPicks: (picks: ArtistPick[]) => void;
  skip: () => void;
}

const KEY = "taste.picks.v1";

const saved = readJson<{ picks: ArtistPick[]; done: boolean }>(KEY, { picks: [], done: false });

export const usePicks = create<PicksState>((set) => ({
  picks: saved.picks,
  done: saved.done,
  setPicks: (picks) => {
    writeJson(KEY, { picks, done: true });
    set({ picks, done: true });
  },
  skip: () => {
    writeJson(KEY, { picks: [], done: true });
    set({ done: true });
  },
}));
