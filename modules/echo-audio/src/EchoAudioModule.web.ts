// browser stand-in for the ios engine, used to design and test the app on a pc:
// <audio> -> dry + convolver (reverb) -> output, with the same api and events.
// pitch follows speed when they are linked (the app does that), a separate pitch
// shift is ios only.
import { EQ_BANDS } from "./EchoAudio.types";
import type {
  EchoAudioApi,
  EchoEvents,
  EchoNowPlaying,
  EchoSource,
  EchoState,
} from "./EchoAudio.types";

type Listener = (payload: never) => void;

class WebEchoAudio implements EchoAudioApi {
  readonly capabilities = { reverb: true, pitch: false, equalizer: true, crossfade: false };
  private eq: BiquadFilterNode[] = [];
  private eqGains = new Array(10).fill(0);
  private eqOn = false;
  private audio = typeof Audio !== "undefined" ? new Audio() : null;
  private context: AudioContext | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private listeners = new Map<keyof EchoEvents, Set<Listener>>();
  private generation = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private reverbMix = 0;
  private pitchCents = 0;
  private rate = 1;

  constructor() {
    const audio = this.audio;
    if (!audio) return;
    audio.crossOrigin = "anonymous";
    audio.preload = "auto";
    audio.addEventListener("ended", () => {
      this.publish();
      this.emit("onEnded", { generation: this.generation });
    });
    audio.addEventListener("play", () => this.startTimer());
    audio.addEventListener("pause", () => {
      this.stopTimer();
      this.publish();
    });
    audio.addEventListener("error", () =>
      this.emit("onError", { message: audio.error?.message || "audio error" }),
    );
  }

  private graph() {
    if (this.context || !this.audio) return;
    const context = new AudioContext();
    const source = context.createMediaElementSource(this.audio);
    this.dry = context.createGain();
    this.wet = context.createGain();
    this.convolver = context.createConvolver();
    this.convolver.buffer = impulse(context, 3.2, 2.4);
    this.eq = EQ_BANDS.map((frequency, i) => {
      const filter = context.createBiquadFilter();
      filter.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
      filter.frequency.value = frequency;
      filter.Q.value = 1.1;
      return filter;
    });
    let chain: AudioNode = source;
    for (const filter of this.eq) chain = chain.connect(filter);
    chain.connect(this.dry).connect(context.destination);
    chain.connect(this.convolver).connect(this.wet).connect(context.destination);
    this.applyEq();
    this.context = context;
    this.applyReverb();
  }

  private applyReverb() {
    const mix = this.reverbMix / 100;
    if (this.dry) this.dry.gain.value = 1 - mix * 0.45;
    if (this.wet) this.wet.gain.value = mix * 1.1;
  }

  private applyRate() {
    if (!this.audio) return;
    this.audio.playbackRate = this.rate;
    // linked speed + pitch ("slowed") is what the browser can do: let pitch follow
    const linked = Math.abs(1200 * Math.log2(this.rate) - this.pitchCents) < 1;
    this.audio.preservesPitch = !linked;
  }

  private emit<K extends keyof EchoEvents>(event: K, payload: Parameters<EchoEvents[K]>[0]) {
    for (const listener of this.listeners.get(event) ?? []) (listener as EchoEvents[K])(payload as never);
  }

  private state(): EchoState {
    const audio = this.audio;
    return {
      position: audio?.currentTime ?? 0,
      duration: Number.isFinite(audio?.duration) ? (audio?.duration ?? 0) : 0,
      playing: Boolean(audio && !audio.paused && !audio.ended),
      generation: this.generation,
    };
  }

  private publish() {
    this.emit("onState", this.state());
  }

  private startTimer() {
    this.stopTimer();
    this.timer = setInterval(() => this.publish(), 250);
    this.publish();
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number> {
    const audio = this.audio;
    if (!audio) return 0;
    this.generation += 1;
    const generation = this.generation;
    audio.src = source.uri;
    this.applyRate();
    await new Promise<void>((resolve, reject) => {
      const done = () => {
        audio.removeEventListener("loadedmetadata", done);
        audio.removeEventListener("error", fail);
        resolve();
      };
      const fail = () => {
        audio.removeEventListener("loadedmetadata", done);
        audio.removeEventListener("error", fail);
        reject(new Error(audio.error?.message || "could not load audio"));
      };
      audio.addEventListener("loadedmetadata", done);
      audio.addEventListener("error", fail);
    });
    if (generation !== this.generation) return -1;
    if (startAt > 0) audio.currentTime = startAt;
    if (autoplay) await this.play();
    else this.publish();
    return audio.duration || 0;
  }

  async preload(source: EchoSource): Promise<string> {
    return source.uri;
  }

  async play() {
    this.graph();
    await this.context?.resume();
    await this.audio?.play();
  }

  async pause() {
    this.audio?.pause();
  }

  async toggle() {
    if (this.audio?.paused) await this.play();
    else await this.pause();
  }

  async stop() {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
    this.publish();
  }

  async seek(seconds: number) {
    if (this.audio) this.audio.currentTime = seconds;
    this.publish();
  }

  async setRate(rate: number) {
    this.rate = rate;
    this.applyRate();
  }

  async setPitch(cents: number) {
    this.pitchCents = cents;
    this.applyRate();
  }

  async setReverb(mix: number) {
    this.reverbMix = mix;
    this.applyReverb();
  }

  private applyEq() {
    this.eq.forEach((filter, i) => (filter.gain.value = this.eqOn ? this.eqGains[i] ?? 0 : 0));
  }

  async setEqualizer(enabled: boolean, gains: number[]) {
    this.eqOn = enabled;
    this.eqGains = gains;
    this.applyEq();
  }

  // the browser preview just switches; the phone engines blend
  async crossfadeTo(source: EchoSource) {
    return this.load(source, 0, true);
  }

  async setNowPlaying(info: EchoNowPlaying) {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: info.title,
      artist: info.artist,
      album: info.album ?? "",
      artwork: info.artworkUrl ? [{ src: info.artworkUrl, sizes: "544x544" }] : [],
    });
    navigator.mediaSession.setActionHandler("nexttrack", () =>
      this.emit("onRemote", { action: "next" }),
    );
    navigator.mediaSession.setActionHandler("previoustrack", () =>
      this.emit("onRemote", { action: "previous" }),
    );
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

/** decaying stereo noise: a simple hall impulse response */
function impulse(context: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++)
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

export default new WebEchoAudio();
