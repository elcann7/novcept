// stand-in engine for expo go, where the native EchoAudio module isn't built in:
// expo-audio (AVPlayer) behind the same api. speed and "slowed" (pitch following
// speed) work; reverb and a separate pitch shift need the real engine (ipa build).
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import type {
  EchoAudioApi,
  EchoEvents,
  EchoNowPlaying,
  EchoSource,
  EchoState,
} from "./EchoAudio.types";

type Listener = (payload: never) => void;
const LOAD_TIMEOUT_MS = 25_000;

class ExpoGoAudio implements EchoAudioApi {
  readonly capabilities = { reverb: false, pitch: false };
  private player: AudioPlayer | null = null;
  private listeners = new Map<keyof EchoEvents, Set<Listener>>();
  private generation = 0;
  private rate = 1;
  private preservesPitch = true;
  private lockScreen = false;
  private lastStatus: AudioStatus | null = null;
  private waiters: ((status: AudioStatus) => void)[] = [];

  private ensure(): AudioPlayer {
    if (this.player) return this.player;
    void setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    });
    const player = createAudioPlayer(null, { updateInterval: 250 });
    player.addListener("playbackStatusUpdate", (status) => this.onStatus(status));
    this.player = player;
    return player;
  }

  private onStatus(status: AudioStatus & { error?: string | null }) {
    this.lastStatus = status;
    for (const waiter of this.waiters.splice(0)) waiter(status);
    if (status.error) this.emit("onError", { message: status.error });
    this.emit("onState", this.state());
    if (status.didJustFinish) this.emit("onEnded", { generation: this.generation });
  }

  private emit<K extends keyof EchoEvents>(event: K, payload: Parameters<EchoEvents[K]>[0]) {
    for (const listener of this.listeners.get(event) ?? []) (listener as EchoEvents[K])(payload as never);
  }

  private state(): EchoState {
    const status = this.lastStatus;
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

  private waitLoaded(generation: number): Promise<AudioStatus> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("audio took too long to load")), LOAD_TIMEOUT_MS);
      const check = (status: AudioStatus & { error?: string | null }) => {
        if (generation !== this.generation) {
          clearTimeout(timer);
          resolve(status);
          return;
        }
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

  async load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number> {
    const player = this.ensure();
    const generation = ++this.generation;
    player.pause();
    player.replace({ uri: source.uri, headers: source.headers });
    this.applyRate(player);
    const status = await this.waitLoaded(generation);
    if (generation !== this.generation) return -1;
    if (startAt > 0) await player.seekTo(startAt);
    if (autoplay) player.play();
    return status.duration;
  }

  async preload(source: EchoSource) {
    return source.uri;
  }

  async play() {
    this.ensure().play();
  }

  async pause() {
    this.player?.pause();
  }

  async toggle() {
    const player = this.ensure();
    if (player.playing) player.pause();
    else player.play();
  }

  async stop() {
    this.player?.pause();
  }

  async seek(seconds: number) {
    await this.player?.seekTo(seconds);
  }

  async setRate(rate: number) {
    this.rate = rate;
    if (this.player) this.applyRate(this.player);
  }

  // pitch only follows speed here: cents that match the speed mean "slowed"
  async setPitch(cents: number) {
    this.preservesPitch = Math.abs(1200 * Math.log2(this.rate) - cents) >= 1;
    if (this.player) this.applyRate(this.player);
  }

  async setReverb() {
    // not available without the native engine
  }

  async setNowPlaying(info: EchoNowPlaying) {
    const player = this.ensure();
    const metadata = {
      title: info.title,
      artist: info.artist,
      albumTitle: info.album,
      artworkUrl: info.artworkUrl,
    };
    if (!this.lockScreen) {
      player.setActiveForLockScreen(true, metadata, { showSeekBackward: false, showSeekForward: false });
      this.lockScreen = true;
    } else player.updateLockScreenMetadata(metadata);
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
