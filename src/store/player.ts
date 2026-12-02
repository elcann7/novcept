// the player: queue, radio (endless "more like this"), transport and effects.
// audio itself runs in the native engine (modules/echo-audio).
import { Platform } from "react-native";
import { create } from "zustand";
import { EchoAudio, ReverbPreset, type EchoSource } from "../../modules/echo-audio";
import type { AudioStream, Track } from "../services/types";
import { artistLine } from "../services/types";
import { resolveStream } from "../services/stream";
import { upNext } from "../services/youtube";
import { useLibrary } from "./library";
import { wantedBy } from "../services/taste";
import { onSquareArt, squareArtOf } from "../services/squareArt";
import { readJson, writeJson } from "./storage";
import { useSettings } from "./settings";
import { useRadioPolicy } from "./radioPolicy";
import { getTrackHighlight, type PeakWindow } from "../services/highlights";

export type RepeatMode = "off" | "all" | "one";

export interface Effects {
  /** 0.5 ... 1.5 */
  rate: number;
  /** pitch follows speed (slowed / nightcore) */
  linked: boolean;
  /** separate pitch shift in semitones, used when not linked */
  semitones: number;
  /** 0 ... 100 */
  reverb: number;
  /** hall length in seconds (0.6 ... 6.0) */
  reverbRoom?: number;
  /** tail decay curve (0.8 ... 5.0) */
  reverbDecay?: number;
  reverbPreset: number;
  eqOn: boolean;
  /** dB per band, EQ_BANDS */
  eq: number[];
}

export const NORMAL_EFFECTS: Effects = {
  rate: 1,
  linked: true,
  semitones: 0,
  reverb: 0,
  reverbRoom: 3.2,
  reverbDecay: 2.4,
  reverbPreset: ReverbPreset.largeHall,
  eqOn: false,
  eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
};

// sound shapes for the 10 bands (32 Hz ... 16 kHz)
/** the names are dictionary keys: `eq.<id>` */
export const EQ_PRESETS: { id: string; gains: number[] }[] = [
  { id: "flat", gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: "hifi", gains: [3, 2, 1, 0, -1, 0, 1, 2, 3, 3] },
  { id: "clarity", gains: [-1, -1, 0, 0, 1, 2, 3, 3, 2, 1] },
  { id: "warmth", gains: [3, 3, 2, 1, 0, -1, -1, -1, -2, -2] },
  { id: "bass", gains: [6, 5, 4, 2, 0, 0, 0, 0, 0, 0] },
  { id: "vocal", gains: [-2, -2, -1, 0, 2, 3, 3, 2, 0, -1] },
  { id: "spacious", gains: [2, 1, 0, -1, -1, 0, 1, 2, 3, 4] },
  { id: "headphones", gains: [2, 2, 1, 0, 0, 0, 1, 1, 2, 2] },
  { id: "night", gains: [-3, -2, -1, 0, 1, 1, 0, -1, -2, -3] },
  { id: "punch", gains: [4, 4, 2, 0, -1, 0, 1, 2, 1, 0] },
];


interface PlayerState {
  queue: Track[];
  index: number;
  /** keep the queue going with youtube music's radio when it runs out */
  radio: boolean;
  playing: boolean;
  loading: boolean;
  position: number;
  duration: number;
  error: string | null;
  repeat: RepeatMode;
  shuffle: boolean;
  effects: Effects;
  /** Highlights / Best Parts mode: jumps to each track's most replayed chorus/drop */
  bestParts: boolean;
  peakWindow: PeakWindow | null;
  keepEffects: boolean;

  current: () => Track | null;
  playTracks: (tracks: Track[], index?: number, options?: { radio?: boolean }) => Promise<void>;
  playTrack: (track: Track) => Promise<void>;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  /** "bəyənmədim": remember it, take it (and its kind) out of what's coming up */
  dislike: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  clearUpcoming: () => void;
  jumpTo: (index: number) => Promise<void>;
  toggle: () => void;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => void;
  setRepeat: (mode: RepeatMode) => void;
  setShuffle: (on: boolean) => void;
  setEffects: (patch: Partial<Effects>) => void;
  setBestParts: (on: boolean) => void;
  setKeepEffects: (on: boolean) => void;
}

const EFFECTS_KEY = "player.effects";
const QUEUE_KEY = "player.queue";
const STREAM_MARGIN_MS = 10 * 60_000;
const RADIO_REFILL_AT = 3;

const streams = new Map<string, AudioStream>();
let loadToken = 0;
let nativeGeneration = -1;
let refilling = false;
/** a blend into the next song has started for this queue position */
let crossfadingFrom = -1;
/** a blend is loading or fading right now */
let blending = false;
/** time it takes to fetch the next song before the blend can start */
// head start for opening the next stream before the blend; the pc opens youtube streams
// slower (seen ~6 s), so it starts earlier there
const CROSSFADE_LEAD_S = Platform.OS === "web" ? 7 : 1.5;

/** the real length of the current song (see AudioStream.durationS); 0 = unknown */
let trustedDuration = 0;
/** load token whose song has already been ended by the length check */
let endedToken = -1;

const lengthOf = (track: Track) =>
  streams.get(track.id)?.durationS ?? useLibrary.getState().downloads[track.id]?.durationS ?? track.durationMs / 1000;

async function sourceFor(track: Track): Promise<EchoSource> {
  const saved = useLibrary.getState().downloads[track.id];
  if (saved) return { uri: saved.file, cacheKey: `dl-${track.id}` };
  let stream = streams.get(track.id);
  if (!stream || stream.expiresAt - Date.now() < STREAM_MARGIN_MS) {
    stream = await resolveStream(track.id);
    streams.set(track.id, stream);
  }
  return {
    uri: stream.url,
    cacheKey: track.id,
    headers: stream.contentLength ? { range: `bytes=0-${stream.contentLength - 1}` } : {},
  };
}

function applyEffects(effects: Effects) {
  void EchoAudio.setRate(effects.rate);
  const cents = effects.linked ? 1200 * Math.log2(effects.rate) : effects.semitones * 100;
  void EchoAudio.setPitch(cents);
  void EchoAudio.setReverb(effects.reverb, effects.reverbPreset);
  (EchoAudio as unknown as { setReverbShape?: (room: number, decay: number) => void }).setReverbShape?.(
    effects.reverbRoom ?? 3.2,
    effects.reverbDecay ?? 2.4,
  );
  void EchoAudio.setEqualizer(effects.eqOn, effects.eq);
}

const unique = (tracks: Track[], exclude: Set<string>) => {
  const seen = new Set(exclude);
  return tracks.filter((track) => {
    if (seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  });
};

// lock screen / control center: the square cover once it is found, the video frame until then
let nowPlayingWatch: (() => void) | null = null;
function pushNowPlaying(track: Track) {
  void EchoAudio.setNowPlaying({
    title: track.title,
    artist: artistLine(track.artists),
    album: track.album?.name,
    artworkUrl: squareArtOf(track),
  });
  nowPlayingWatch?.();
  nowPlayingWatch = onSquareArt(track.id, (uri) => {
    nowPlayingWatch?.();
    nowPlayingWatch = null;
    void EchoAudio.setNowPlaying({
      title: track.title,
      artist: artistLine(track.artists),
      album: track.album?.name,
      artworkUrl: uri,
    });
  });
}

export const usePlayer = create<PlayerState>((set, get) => {
  const persistQueue = () => {
    const { queue, index, radio } = get();
    writeJson(QUEUE_KEY, { queue: queue.slice(0, 200), index, radio });
  };

  /** play queue[index]; earlier requests that are still loading are dropped */
  const load = async (autoplay = true, startAt = 0) => {
    const track = get().current();
    if (!track) return;
    if (!get().keepEffects) {
      const reset = { ...get().effects, rate: NORMAL_EFFECTS.rate, semitones: 0, reverb: 0 };
      set({ effects: reset });
      applyEffects(reset);
    }
    const token = ++loadToken;
    crossfadingFrom = -1;
    trustedDuration = 0;
    let targetStart = startAt;
    let peak: PeakWindow | null = null;
    if (get().bestParts && startAt === 0) {
      peak = await getTrackHighlight(track, track.durationMs / 1000);
      if (token !== loadToken) return;
      targetStart = peak.start;
    }
    set({ loading: true, error: null, position: targetStart, duration: track.durationMs / 1000, peakWindow: peak });
    pushNowPlaying(track);
    try {
      const source = await sourceFor(track);
      if (token !== loadToken) return;
      const duration = await EchoAudio.load(source, targetStart, autoplay);
      if (token !== loadToken || duration < 0) return;
      nativeGeneration = (await EchoAudio.getState()).generation;
      trustedDuration = lengthOf(track);
      const finalDur = trustedDuration || duration || get().duration;
      if (get().bestParts && !peak && finalDur > 55) {
        const computed = await getTrackHighlight(track, finalDur);
        if (token === loadToken) set({ peakWindow: computed });
      }
      set({ loading: false, duration: finalDur });
      // `recent` is written by the play tracker once the song was really listened to
      void prefetchNext();
      void refillRadio();
    } catch (error) {
      if (token !== loadToken) return;
      // the url may have expired between resolving and downloading: retry once fresh
      if (streams.has(track.id)) {
        streams.delete(track.id);
        return load(autoplay, startAt);
      }
      set({
        loading: false,
        playing: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const prefetchNext = async () => {
    const { queue, index } = get();
    const next = queue[index + 1];
    if (!next) return;
    try {
      await EchoAudio.preload(await sourceFor(next));
    } catch {
      // it gets another try when it starts
    }
  };

  const refillRadio = async () => {
    const { queue, index, radio } = get();
    if (!radio || !useSettings.getState().radio || refilling || queue.length - index > RADIO_REFILL_AT) return;
    const seed = queue[queue.length - 1] ?? queue[index];
    if (!seed) return;
    refilling = true;
    try {
      const more = await upNext(seed.id);
      const recent = useLibrary.getState().recent.slice(0, 25).map((track) => track.id);
      const wanted = wantedBy(useLibrary.getState());
      const fresh = useRadioPolicy.getState().policy(
        unique(more, new Set([...get().queue.map((track) => track.id), ...recent])).filter(wanted),
      );
      if (fresh.length) {
        set({ queue: [...get().queue, ...fresh.slice(0, 25)] });
        persistQueue();
      }
    } catch {
      // no radio this time; the queue just ends
    } finally {
      refilling = false;
    }
  };

  const advance = async (fromEnd: boolean) => {
    const { queue, index, repeat } = get();
    // played to the end: a full listen, even if the 60 % mark was jumped over
    const finished = queue[index];
    if (fromEnd && finished && listenedKey !== `${index}:${finished.id}`) {
      listenedKey = `${index}:${finished.id}`;
      useLibrary.getState().listened(finished);
    }
    if (fromEnd && repeat === "one") {
      endedToken = -1;
      EchoAudio.seek(0);
      void EchoAudio.play();
      return;
    }
    if (index + 1 < queue.length) {
      set({ index: index + 1 });
    } else if (repeat === "all" && queue.length) {
      set({ index: 0 });
    } else {
      await refillRadio();
      if (get().index + 1 >= get().queue.length) {
        set({ playing: false });
        return;
      }
      set({ index: get().index + 1 });
    }
    persistQueue();
    await load(true);
  };

  // apple music style: the next song starts under the end of this one.
  // one blend at a time: the old song keeps reporting "almost over" while the next
  // one loads, which used to start a second blend and skip a song.
  const crossfadeNext = async () => {
    const { queue, index, repeat } = get();
    const seconds = useSettings.getState().crossfade;
    const next = queue[index + 1];
    if (!next || repeat === "one" || blending) return;
    blending = true;
    crossfadingFrom = index;
    const token = ++loadToken;
    try {
      const source = await sourceFor(next);
      if (token !== loadToken) return;
      const duration = await EchoAudio.crossfadeTo(source, seconds);
      if (token !== loadToken || duration < 0) return;
      // the next song is audible now: switch the app over to it
      nativeGeneration = (await EchoAudio.getState()).generation;
      trustedDuration = lengthOf(next);
      set({ index: index + 1, duration: trustedDuration || duration || next.durationMs / 1000, position: 0, error: null });
      persistQueue();
      pushNowPlaying(next);
      void prefetchNext();
      void refillRadio();
    } catch {
      // the blend didn't happen: the song plays out and the next one starts as usual
      crossfadingFrom = -1;
    } finally {
      blending = false;
    }
  };

  let listenedKey = "";

  // native engine -> store
  EchoAudio.addListener("onState", (state) => {
    if (state.generation !== nativeGeneration && get().loading) return;
    // the engine's own length can't be trusted for youtube's fragmented files
    const length = trustedDuration || state.duration;
    set({
      position: Math.min(state.position, length || state.position),
      duration: length || get().duration,
      playing: state.playing,
    });
    // Best Parts (Highlights) mode: advance cleanly when the peak chorus clip finishes
    const peak = get().peakWindow;
    if (get().bestParts && peak && state.playing && !get().loading && !blending && state.position >= peak.end - 0.3 && endedToken !== loadToken) {
      endedToken = loadToken;
      void advance(true);
      return;
    }
    // the song is over at its real length, whatever the player thinks
    if (trustedDuration > 0 && state.playing && !get().loading && !blending && state.position >= trustedDuration - 0.3 && endedToken !== loadToken) {
      endedToken = loadToken;
      void advance(true);
      return;
    }
    const seconds = useSettings.getState().crossfade;
    const { index, effects, loading, queue } = get();
    // a play counts for your taste once most of it was heard (60 %, at most 2.5 min);
    // leaving earlier is a skip (see next())
    const current = queue[index];
    if (current && !loading && listenedKey !== `${index}:${current.id}`) {
      const needed = Math.min(150, (length || current.durationMs / 1000) * 0.6);
      if (state.position >= needed && needed > 0) {
        listenedKey = `${index}:${current.id}`;
        useLibrary.getState().listened(current);
      }
    }
    if (
      seconds > 0 &&
      EchoAudio.capabilities.crossfade &&
      state.playing &&
      !loading &&
      crossfadingFrom !== index &&
      !blending &&
      length > seconds + 4
    ) {
      const remaining = (length - state.position) / effects.rate;
      if (remaining <= seconds + CROSSFADE_LEAD_S) void crossfadeNext();
    }
  });
  EchoAudio.addListener("onEnded", (event) => {
    if (event.generation !== nativeGeneration) return;
    void advance(true);
  });
  EchoAudio.addListener("onRemote", (event) => {
    if (event.action === "next") void get().next();
    if (event.action === "previous") void get().previous();
  });
  EchoAudio.addListener("onError", (event) => set({ error: event.message }));

  const savedQueue = readJson<{ queue: Track[]; index: number; radio: boolean }>(QUEUE_KEY, {
    queue: [],
    index: 0,
    radio: true,
  });
  const savedEffects = useSettings.getState().keepEffects
    ? { ...NORMAL_EFFECTS, ...readJson<Partial<Effects>>(EFFECTS_KEY, {}) }
    : NORMAL_EFFECTS;
  applyEffects(savedEffects);

  return {
    queue: savedQueue.queue,
    index: Math.min(savedQueue.index, Math.max(0, savedQueue.queue.length - 1)),
    radio: savedQueue.radio,
    playing: false,
    loading: false,
    position: 0,
    duration: 0,
    error: null,
    repeat: "off",
    shuffle: false,
    effects: savedEffects,
    bestParts: false,
    peakWindow: null,
    keepEffects: useSettings.getState().keepEffects,

    current: () => get().queue[get().index] ?? null,

    playTracks: async (tracks, index = 0, options = {}) => {
      if (!tracks.length) return;
      let queue = tracks;
      let start = index;
      if (get().shuffle) {
        const first = tracks[index];
        const rest = tracks.filter((_, i) => i !== index).sort(() => Math.random() - 0.5);
        queue = [first, ...rest];
        start = 0;
      }
      set({ queue, index: start, radio: (options.radio ?? true) && useSettings.getState().radio });
      persistQueue();
      await load(true);
    },

    // a single song (search, home): play it and let the radio pick what follows
    playTrack: async (track) => {
      await get().playTracks([track], 0, { radio: true });
    },

    playNext: (track) => {
      const queue = [...get().queue];
      queue.splice(get().index + 1, 0, track);
      set({ queue });
      persistQueue();
      void prefetchNext();
    },

    dislike: (track) => {
      useLibrary.getState().dislike(track);
      const { queue, index } = get();
      const wanted = wantedBy(useLibrary.getState());
      const upcoming = queue.slice(index + 1).filter(wanted);
      const playingIt = queue[index]?.id === track.id;
      set({ queue: [...queue.slice(0, index + 1), ...upcoming] });
      persistQueue();
      if (playingIt) {
        // no skip counted on top of the dislike
        listenedKey = `${index}:${track.id}`;
        void advance(false);
      }
    },

    addToQueue: (track) => {
      set({ queue: [...get().queue, track] });
      persistQueue();
    },

    removeFromQueue: (at) => {
      const { queue, index } = get();
      if (at === index) return;
      set({ queue: queue.filter((_, i) => i !== at), index: at < index ? index - 1 : index });
      persistQueue();
    },

    clearUpcoming: () => {
      const { queue, index } = get();
      if (index + 1 >= queue.length) return;
      set({ queue: queue.slice(0, index + 1) });
      persistQueue();
    },

    jumpTo: async (at) => {
      if (at < 0 || at >= get().queue.length) return;
      set({ index: at });
      persistQueue();
      await load(true);
    },

    toggle: () => {
      const { playing, loading, duration } = get();
      if (loading) return;
      // after a restart the queue is back but nothing is loaded yet
      if (!playing && duration === 0 && get().current()) {
        void load(true, get().position);
        return;
      }
      void EchoAudio.toggle();
    },

    next: () => {
      // leaving a song before most of it was heard says "not this one"
      const { queue, index, position } = get();
      const current = queue[index];
      if (current && !get().loading && position >= 0 && listenedKey !== `${index}:${current.id}`) useLibrary.getState().skipped(current);
      return advance(false);
    },

    previous: async () => {
      if (get().position > 3 || get().index === 0) {
        get().seek(0);
        return;
      }
      set({ index: get().index - 1 });
      persistQueue();
      await load(true);
    },

    seek: (seconds) => {
      const length = trustedDuration || get().duration;
      const target = length > 0 ? Math.max(0, Math.min(seconds, length - 0.5)) : seconds;
      // scrubbing cancels a blend that is still loading
      if (blending) {
        ++loadToken;
        blending = false;
      }
      // Only skip crossfade if the user scrubbed literally onto the final second;
      // scrubbing into the crossfade window (e.g. 11s left with 12s crossfade) allows immediate smooth blending.
      const fade = useSettings.getState().crossfade;
      crossfadingFrom = fade > 0 && length > 0 && length - target < 1.2 ? get().index : -1;
      set({ position: target });
      void EchoAudio.seek(target);
    },

    setRepeat: (repeat) => set({ repeat }),
    setShuffle: (shuffle) => set({ shuffle }),

    setEffects: (patch) => {
      const effects = { ...get().effects, ...patch };
      writeJson(EFFECTS_KEY, effects);
      set({ effects });
      applyEffects(effects);
    },

    setBestParts: (bestParts) => {
      set({ bestParts, peakWindow: bestParts ? get().peakWindow : null });
      const cur = get().current();
      if (bestParts && cur) {
        void getTrackHighlight(cur, get().duration || cur.durationMs / 1000).then((peak) => {
          if (!get().bestParts || get().current()?.id !== cur.id) return;
          set({ peakWindow: peak });
          if (get().playing) get().seek(peak.start);
        });
      }
    },

    setKeepEffects: (keepEffects) => {
      set({ keepEffects });
      useSettings.getState().set({ keepEffects });
    },
  };
});
