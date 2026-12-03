// Dalga's state: which songs belong to it (so the hero knows it is playing, and the
// radio refill knows when to apply the ratio) and how to start it.
import { create } from "zustand";
import { buildWave, blend, knownArtistSet, NOVELTY_RATIO } from "../services/wave";
import { tasteSeeds } from "../services/forYou";
import { withPicks } from "../services/taste";
import { withSquareArt } from "../services/squareArt";
import type { Track } from "../services/types";
import { useLibrary } from "./library";
import { usePicks } from "./picks";
import { usePlayer } from "./player";
import { useRadioPolicy } from "./radioPolicy";
import { useSettings } from "./settings";
import { topArtists } from "./plays";
import { readJson, writeJson } from "./storage";

const KEY = "wave.ids.v1";
const CAP = 300;

interface WaveState {
  /** ids of every song Dalga has queued (first batch and refills) */
  ids: Record<string, true>;
  loading: boolean;
  /** the mood chip picked on Home (PC parity: For You, Late Night, Focus ...) */
  mood: string;
  /** "Full Tracks | Best Parts" switch on the hero card (a visual preference for now) */
  bestParts: boolean;
  setBestParts: (on: boolean) => void;
  /** false when there is no taste to start from */
  start: (mood?: string) => Promise<boolean>;
}

const saved = readJson<string[]>(KEY, []);

const remember = (tracks: Track[]) => {
  const ids = { ...useWave.getState().ids };
  for (const track of tracks) ids[track.id] = true;
  const keys = Object.keys(ids);
  if (keys.length > CAP) for (const key of keys.slice(0, keys.length - CAP)) delete ids[key];
  writeJson(KEY, Object.keys(ids));
  useWave.setState({ ids });
};

/** every artist the user has a history with (plays, listening log, likes, picks) */
function knownArtists() {
  const taste = useLibrary.getState();
  let logged: string[] = [];
  try {
    logged = topArtists("all", 300).map((entry) => entry.artist);
  } catch {
    // the listening log is unavailable: the library's own history is still used
  }
  return knownArtistSet({
    names: [...Object.keys(taste.artistPlays), ...usePicks.getState().picks.map((pick) => pick.name), ...logged],
    tracks: [...taste.recent, ...taste.liked],
  });
}

export const useWave = create<WaveState>((set, get) => ({
  ids: Object.fromEntries(saved.map((id) => [id, true as const])),
  loading: false,
  mood: "for-you",
  bestParts: false,
  setBestParts: (bestParts) => set({ bestParts }),
  start: async (mood) => {
    if (get().loading) return false;
    if (mood) set({ mood });
    const taste = useLibrary.getState();
    const seeds = tasteSeeds(withPicks(taste.artistPlays, usePicks.getState().picks), taste.recent, taste.liked, taste);
    if (!seeds.length) return false;
    set({ loading: true });
    try {
      const tracks = await buildWave(seeds, taste.recent.slice(0, 25), taste, knownArtists(), useSettings.getState().waveNovelty);
      if (!tracks.length) return false;
      remember(tracks);
      usePlayer.getState().setShuffle(false);
      await usePlayer.getState().playTracks(withSquareArt(tracks), 0, { radio: true });
      return true;
    } finally {
      set({ loading: false });
    }
  },
}));

/** Dalga is what is playing: the current song is one it queued */
export const useWaveActive = () => {
  const ids = useWave((state) => state.ids);
  return usePlayer((state) => Boolean(state.queue[state.index] && ids[state.queue[state.index]!.id]));
};

// the player's radio refill keeps the chosen ratio while a Dalga song is playing;
// for anything else it queues what it was given, as before
useRadioPolicy.setState({
  policy: (candidates) => {
    const { queue, index } = usePlayer.getState();
    const current = queue[index];
    if (!current || !useWave.getState().ids[current.id]) return candidates;
    const picked = blend(candidates, knownArtists(), NOVELTY_RATIO[useSettings.getState().waveNovelty], 25);
    if (picked.length) remember(picked);
    return picked.length ? picked : candidates;
  },
});
