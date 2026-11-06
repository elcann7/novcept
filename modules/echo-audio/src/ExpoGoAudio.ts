// stand-in engine for expo go, where the native EchoAudio module isn't built in:
// expo-audio players (AVPlayer) behind the same api, so songs can blend into each
// other. speed and "slowed" work; reverb, eq and a separate pitch shift need the
// real engine (ipa build).
//
// every song gets its own player. reusing one with replace() let the previous
// song's last status (its length, a position near its end) arrive after the switch
// and pass for the new song's: wrong lengths, and songs "ending" right away.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import type {
  EchoAudioApi,
  EchoEvents,
  EchoNowPlaying,
  EchoSource,
  EchoState,
} from "./EchoAudio.types";

type Listener = (payload: never) => void;
type Status = AudioStatus & { error?: string | null };

interface Deck {
  player: AudioPlayer;
  generation: number;
  status: Status | null;
  /** resolves the pending load once this player has its song */
  onLoaded?: (status: Status | Error) => void;
  removeListener: () => void;
}

// every player this app has made, across reloads of this file. a player the engine
// no longer knows about would keep playing with no way to stop it, so each switch
// sweeps them: anything that isn't the current song, the one fading out or the one
// loading for a blend is stopped and freed.
const registry: { players: Set<AudioPlayer>; engine?: { dispose(): void } } =
  ((globalThis as Record<string, unknown>).__echoGoAudio as typeof registry) ??
  ((globalThis as Record<string, unknown>).__echoGoAudio = { players: new Set<AudioPlayer>() });

const LOAD_TIMEOUT_MS = 25_000;
const FADE_TICK_MS = 50;

class ExpoGoAudio implements EchoAudioApi {
  readonly capabilities = { reverb: false, pitch: false, equalizer: false, crossfade: true };
  private deck: Deck | null = null;
  /** the song fading out under a blend */
  private outgoing: Deck | null = null;
  private listeners = new Map<keyof EchoEvents, Set<Listener>>();
  private generation = 0;
  private rate = 1;
  private preservesPitch = true;
  private metadata: EchoNowPlaying | null = null;
  private fade: ReturnType<typeof setInterval> | null = null;
  private modeSet = false;
  /** the next song loading for a blend (not audible yet) */
  private pending: Deck | null = null;

  private ensureMode() {
    if (this.modeSet) return;
    this.modeSet = true;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });
  }

  private createDeck(source: EchoSource, generation: number, volume: number): Deck {
    this.ensureMode();
    const player = createAudioPlayer({ uri: source.uri, headers: source.headers }, { updateInterval: 250 });
    registry.players.add(player);
    player.volume = volume;
    this.applyRate(player);
    const deck: Deck = { player, generation, status: null, removeListener: () => {} };
    const subscription = player.addListener("playbackStatusUpdate", (status: Status) => this.onStatus(deck, status));
    deck.removeListener = () => subscription.remove();
    return deck;
  }

  private release(deck: Deck | null) {
    if (!deck) return;
    deck.onLoaded?.(new Error("replaced"));
    deck.onLoaded = undefined;
    deck.removeListener();
    stopPlayer(deck.player);
  }

  /** stop every player that isn't one of ours right now */
  private sweep(...keep: (Deck | null | undefined)[]) {
    const live = new Set(keep.filter(Boolean).map((deck) => deck!.player));
    for (const player of registry.players) if (!live.has(player)) stopPlayer(player);
  }

  /** a reload of this file replaces the engine: silence the old one first */
  dispose() {
    this.stopFade();
    this.release(this.deck);
    this.release(this.pending);
    this.deck = null;
    this.pending = null;
    this.sweep();
  }

  private onStatus(deck: Deck, status: Status) {
    deck.status = status;
    if (deck.onLoaded) {
      if (status.error) deck.onLoaded(new Error(status.error));
      else if (status.isLoaded && status.duration > 0) deck.onLoaded(status);
    }
    if (deck !== this.deck) return;
    if (status.error) this.emit("onError", { message: status.error });
    this.emit("onState", this.state());
    if (status.didJustFinish) this.emit("onEnded", { generation: deck.generation });
  }

  private waitLoaded(deck: Deck): Promise<Status> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        deck.onLoaded = undefined;
        reject(new Error("audio took too long to load"));
      }, LOAD_TIMEOUT_MS);
      deck.onLoaded = (result) => {
        clearTimeout(timer);
        deck.onLoaded = undefined;
        if (result instanceof Error) reject(result);
        else resolve(result);
      };
    });
  }

  private emit<K extends keyof EchoEvents>(event: K, payload: Parameters<EchoEvents[K]>[0]) {
    for (const listener of this.listeners.get(event) ?? []) (listener as EchoEvents[K])(payload as never);
  }

  private state(): EchoState {
    const status = this.deck?.status;
    return {
      position: status?.currentTime ?? 0,
      duration: status?.duration ?? 0,
      playing: Boolean(status?.playing),
      generation: this.deck?.generation ?? this.generation,
    };
  }

  private applyRate(player: AudioPlayer) {
    player.shouldCorrectPitch = this.preservesPitch;
    player.setPlaybackRate(this.rate, this.preservesPitch ? "high" : undefined);
  }

  private stopFade() {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
    this.release(this.outgoing);
    this.outgoing = null;
    if (this.deck) this.deck.player.volume = 1;
  }

  private lockScreen() {
    const deck = this.deck;
    if (!deck || !this.metadata) return;
    deck.player.setActiveForLockScreen(
      true,
      {
        title: this.metadata.title,
        artist: this.metadata.artist,
        albumTitle: this.metadata.album,
        artworkUrl: this.metadata.artworkUrl,
      },
      { showSeekBackward: false, showSeekForward: false },
    );
  }

  async load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number> {
    this.stopFade();
    const generation = ++this.generation;
    this.release(this.deck);
    this.release(this.pending);
    this.pending = null;
    const deck = this.createDeck(source, generation, 1);
    this.deck = deck;
    this.sweep(deck);
    let status: Status;
    try {
      status = await this.waitLoaded(deck);
    } catch (error) {
      if (generation !== this.generation) return -1;
      throw error;
    }
    if (generation !== this.generation) return -1;
    if (startAt > 0) await deck.player.seekTo(startAt);
    if (autoplay) deck.player.play();
    this.lockScreen();
    return status.duration;
  }

  async crossfadeTo(source: EchoSource, seconds: number): Promise<number> {
    this.stopFade();
    const generation = ++this.generation;
    this.release(this.pending);
    const incoming = this.createDeck(source, generation, 0);
    this.pending = incoming;
    let status: Status;
    try {
      status = await this.waitLoaded(incoming);
    } catch (error) {
      this.release(incoming);
      if (generation !== this.generation) return -1;
      throw error;
    } finally {
      if (this.pending === incoming) this.pending = null;
    }
    if (generation !== this.generation) {
      this.release(incoming);
      return -1;
    }
    const outgoing = this.deck;
    this.sweep(outgoing, incoming);
    incoming.player.play();
    // the new song is now the one the app follows
    this.deck = incoming;
    this.outgoing = outgoing;
    this.lockScreen();
    const started = Date.now();
    const length = Math.max(0.2, seconds) * 1000;
    this.fade = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / length);
      // equal-power curve: no dip in loudness halfway
      incoming.player.volume = Math.sin((t * Math.PI) / 2);
      if (outgoing) outgoing.player.volume = Math.cos((t * Math.PI) / 2);
      if (t >= 1) {
        this.stopFade();
        this.sweep(this.deck);
      }
    }, FADE_TICK_MS);
    return status.duration;
  }

  async preload(source: EchoSource) {
    return source.uri;
  }

  async play() {
    this.deck?.player.play();
  }

  async pause() {
    this.stopFade();
    this.deck?.player.pause();
  }

  async toggle() {
    if (this.deck?.player.playing) await this.pause();
    else this.deck?.player.play();
  }

  async stop() {
    await this.pause();
  }

  async seek(seconds: number) {
    // a seek ends any blend: only the song you're scrubbing keeps playing, and a
    // blend still loading is dropped (crossfadeTo sees the generation move on)
    this.stopFade();
    if (this.pending) this.generation++;
    await this.deck?.player.seekTo(seconds);
  }

  async setRate(rate: number) {
    this.rate = rate;
    for (const deck of [this.deck, this.outgoing]) if (deck) this.applyRate(deck.player);
  }

  // pitch only follows speed here: cents that match the speed mean "slowed"
  async setPitch(cents: number) {
    this.preservesPitch = Math.abs(1200 * Math.log2(this.rate) - cents) >= 1;
    for (const deck of [this.deck, this.outgoing]) if (deck) this.applyRate(deck.player);
  }

  async setReverb() {
    // needs the native engine
  }

  async setEqualizer() {
    // needs the native engine
  }

  async setNowPlaying(info: EchoNowPlaying) {
    this.metadata = info;
    if (this.deck) this.deck.player.updateLockScreenMetadata({
      title: info.title,
      artist: info.artist,
      albumTitle: info.album,
      artworkUrl: info.artworkUrl,
    });
  }

  async getState() {
    return this.state();
  }

  addListener<K extends keyof EchoEvents>(event: K, listener: EchoEvents[K]) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener);
    return { remove: () => set?.delete(listener as Listener) };
  }
}

function stopPlayer(player: AudioPlayer) {
  registry.players.delete(player);
  try {
    player.pause();
    player.clearLockScreenControls();
    player.remove();
  } catch {
    // already gone
  }
}

registry.engine?.dispose();
const engine = new ExpoGoAudio();
registry.engine = engine;

export default engine;
