import { create } from "zustand";
import { readJson, writeJson } from "./storage";

export type LyricsSize = "small" | "medium" | "large";

export interface Settings {
  /** keep playing songs in the same taste when a queue ends */
  radio: boolean;
  /** karaoke: light up the words as they are sung */
  wordByWord: boolean;
  lyricsSize: LyricsSize;
  /** the moving color backdrop (off = still, saves battery) */
  ambientMotion: boolean;
  /** start the player with the effects of last time */
  keepEffects: boolean;
}

const DEFAULTS: Settings = {
  radio: true,
  wordByWord: true,
  lyricsSize: "medium",
  ambientMotion: true,
  keepEffects: true,
};

const KEY = "settings.v1";

export const useSettings = create<Settings & { set: (patch: Partial<Settings>) => void }>((set, get) => ({
  ...DEFAULTS,
  ...readJson<Partial<Settings>>(KEY, {}),
  set: (patch) => {
    set(patch);
    const { set: _set, ...values } = get();
    writeJson(KEY, values);
  },
}));
