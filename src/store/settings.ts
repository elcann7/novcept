import { create } from "zustand";
import { readJson, writeJson } from "./storage";

export type LyricsSize = "small" | "medium" | "large";

export interface Settings {
  /** keep playing songs in the same taste when a queue ends */
  radio: boolean;
  lyricsSize: LyricsSize;
  /** the moving color backdrop (off = still, saves battery) */
  ambientMotion: boolean;
  /** start the player with the effects of last time */
  keepEffects: boolean;
  /** seconds songs blend into each other (0 = straight cut) */
  crossfade: number;
  /** shown on the profile button and in the menu */
  displayName: string;
}

const DEFAULTS: Settings = {
  radio: true,
  lyricsSize: "medium",
  ambientMotion: true,
  keepEffects: true,
  crossfade: 6,
  displayName: "Elcan",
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
