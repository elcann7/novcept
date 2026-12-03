import { create } from "zustand";
import { readJson, writeJson } from "./storage";
import type { Track } from "../services/types";

export type CacheMode = "off" | "favorites" | "all";
export type LyricsSize = "small" | "medium" | "large";
/** how much of Dalga is artists the user has not heard yet: ~10 %, ~40 %, ~70 % */
export type WaveNovelty = "known" | "balanced" | "fresh";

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
  /** shown as @handle on the profile (without the @) */
  handle: string;
  /** a photo the user picked, copied into the app's document folder (null = a neutral person glyph) */
  avatarUri: string | null;
  /** the short bio under the name on the profile */
  bio: string;
  waveNovelty: WaveNovelty;
  /** which streamed songs are kept on the phone for offline: none, only liked ones, or everything played */
  cacheMode: CacheMode;
  /** the Favorite Song spotlight on the profile (null = none picked) */
  pinnedAnthem: Track | null;
}

export const DEFAULTS: Settings = {
  radio: true,
  lyricsSize: "medium",
  ambientMotion: true,
  keepEffects: true,
  crossfade: 6,
  displayName: "",
  handle: "",
  avatarUri: null,
  bio: "",
  waveNovelty: "balanced",
  cacheMode: "favorites",
  pinnedAnthem: null,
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
