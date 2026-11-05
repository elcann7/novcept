// stand-in engine for expo go, where the native EchoAudio module isn't built in:
// two expo-audio players (AVPlayer) behind the same api, so songs can blend into
// each other. speed and "slowed" work; reverb, eq and a separate pitch shift need
// the real engine (ipa build).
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
const LOAD_TIMEOUT_MS = 25_000;
const FADE_TICK_MS = 50;

class ExpoGoAudio implements EchoAudioApi {
  readonly capabilities = { reverb: false, pitch: false, equalizer: false, crossfade: true };
  private players: AudioPlayer[] = [];
  private active = 0;
  private listeners = new Map<keyof EchoEvents, Set<Listener>>();
  private generation = 0;
  private rate = 1;
  private preservesPitch = true;
  private metadata: EchoNowPlaying | null = null;
  private lockScreenOn = -1;
  private last: (Status | null)[] = [null, null];
  private waiters: ((index: number, status: Status) => void)[] = [];
  private fade: ReturnType<typeof setInterval> | null = null;

  private ensure(): AudioPlayer[] {
    if (this.players.length) return this.players;
    void setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: "doNotMix" });
    this.players = [0, 1].map((index) => {
      const player = createAudioPlayer(null, { updateInterval: 250 });
      player.addListener("playbackStatusUpdate", (status) => this.onStatus(index, status));
      return player;
    });
    return this.players;
  }

  private get current(): AudioPlayer {
    return this.ensure()[this.active];
  }

  private onStatus(index: number, status: Status) {
    this.last[index] = status;
    for (const waiter of this.waiters.splice(0)) waiter(index, status);
    if (index !== this.active) return;
    if (status.error) this.emit("onError", { message: status.error });
    this.emit("onState", this.state());
    if (status.didJustFinish) this.emit("onEnded", { generation: this.generation });
  }

  private emit<K extends keyof EchoEvents>(event: K, payload: Parameters<EchoEvents[K]>[0]) {
    for (const listener of this.listeners.get(event) ?? []) (listener as EchoEvents[K])(payload as never);
  }

  private state(): EchoState {
    const status = this.last[this.active];
    return {
      position: status?.currentTime ?? 0,
      duration: status?.duration ?? 0,
      playing: Boolean(status?.playing),
      generation: this.generation,
    };
  }

  private applyRate(player: AudioPlayer) {
    player.shouldCorrectPitch = this.preservesPitch;
    player.setPlaybackRate(this.rate, this.preservesPitch ? "high" : undefined);
  }

  private waitLoaded(index: number, generation: number): Promise<Status> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("audio took too long to load")), LOAD_TIMEOUT_MS);
      const check = (from: number, status: Status) => {
        if (generation !== this.generation) {
          clearTimeout(timer);
          resolve(status);
          return;
        }
        if (from !== index) return this.waiters.push(check);
        if (status.error) {
          clearTimeout(timer);
          reject(new Error(status.error));
        } else if (status.isLoaded && status.duration > 0) {
          clearTimeout(timer);
          resolve(status);
        } else this.waiters.push(check);
      };
      this.waiters.push(check);
    });
  }

  private stopFade() {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
  }

  private lockScreen() {
    const player = this.current;
    if (!this.metadata) return;
    const metadata = {
      title: this.metadata.title,
      artist: this.metadata.artist,
      albumTitle: this.metadata.album,
      artworkUrl: this.metadata.artworkUrl,
    };
    if (this.lockScreenOn !== this.active) {
      this.players[1 - this.active]?.clearLockScreenControls();
      player.setActiveForLockScreen(true, metadata, { showSeekBackward: false, showSeekForward: false });
      this.lockScreenOn = this.active;
    } else player.updateLockScreenMetadata(metadata);
  }

  async load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number> {
    const players = this.ensure();
    this.stopFade();
    const generation = ++this.generation;
    players[1 - this.active].pause();
    const player = this.current;
    player.pause();
    player.volume = 1;
    player.replace({ uri: source.uri, headers: source.headers });
    this.applyRate(player);
    const status = await this.waitLoaded(this.active, generation);
    if (generation !== this.generation) return -1;
    if (startAt > 0) await player.seekTo(startAt);
    if (autoplay) player.play();
    return status.duration;
  }

  async crossfadeTo(source: EchoSource, seconds: number): Promise<number> {
    const players = this.ensure();
    this.stopFade();
    const generation = ++this.generation;
    const from = this.active;
    const to = 1 - from;
    const incoming = players[to];
    const outgoing = players[from];
    incoming.volume = 0;
    incoming.replace({ uri: source.uri, headers: source.headers });
    this.applyRate(incoming);
    const status = await this.waitLoaded(to, generation);
    if (generation !== this.generation) return -1;
    incoming.play();
    // the new song is now the one the app follows
    this.active = to;
    this.lockScreen();
    const started = Date.now();
    const length = Math.max(0.2, seconds) * 1000;
    this.fade = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / length);
      // equal-power curve: no dip in loudness halfway
      incoming.volume = Math.sin((t * Math.PI) / 2);
      outgoing.volume = Math.cos((t * Math.PI) / 2);
      if (t >= 1) {
        this.stopFade();
        outgoing.pause();
        outgoing.volume = 1;
      }
    }, FADE_TICK_MS);
    return status.duration;
  }

  async preload(source: EchoSource) {
    return source.uri;
  }

  async play() {
    this.current.play();
  }

  async pause() {
    this.stopFade();
    this.players[1 - this.active]?.pause();
    this.current.pause();
    this.current.volume = 1;
  }

  async toggle() {
    if (this.current.playing) await this.pause();
    else this.current.play();
  }

  async stop() {
    await this.pause();
  }

  async seek(seconds: number) {
    await this.current.seekTo(seconds);
  }

  async setRate(rate: number) {
    this.rate = rate;
    this.ensure().forEach((player) => this.applyRate(player));
  }

  // pitch only follows speed here: cents that match the speed mean "slowed"
  async setPitch(cents: number) {
    this.preservesPitch = Math.abs(1200 * Math.log2(this.rate) - cents) >= 1;
    this.ensure().forEach((player) => this.applyRate(player));
  }

  async setReverb() {
    // needs the native engine
  }

  async setEqualizer() {
    // needs the native engine
  }

  async setNowPlaying(info: EchoNowPlaying) {
    this.metadata = info;
    this.ensure();
    this.lockScreen();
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

export default new ExpoGoAudio();
