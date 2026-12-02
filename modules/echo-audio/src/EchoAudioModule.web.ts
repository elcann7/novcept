// browser / pc engine: two <audio> decks so the next song can start under the end of
// this one (the mix), each deck -> its own gain -> shared 10-band eq -> dry + convolver
// (reverb) -> output. same api and events as the ios engine.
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

interface Deck {
  audio: HTMLAudioElement;
  gain: GainNode | null;
}

class WebEchoAudio implements EchoAudioApi {
  readonly capabilities = { reverb: true, pitch: false, equalizer: true, crossfade: true };
  private eq: BiquadFilterNode[] = [];
  private eqGains = new Array(10).fill(0);
  private eqOn = false;
  private decks: Deck[] = [];
  /** index of the deck the app is looking at */
  private live = 0;
  private context: AudioContext | null = null;
  private dry: GainNode | null = null;
  private wet: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private listeners = new Map<keyof EchoEvents, Set<Listener>>();
  private generation = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;
  private reverbMix = 0;
  private reverbRoom = 3.2;
  private reverbDecay = 2.4;
  private pitchCents = 0;
  private rate = 1;
  private master: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private vol = 1;

  constructor() {
    if (typeof Audio === "undefined") return;
    for (let i = 0; i < 2; i++) {
      const audio = new Audio();
      audio.crossOrigin = "anonymous";
      audio.preload = "auto";
      const deck: Deck = { audio, gain: null };
      // only the live deck talks to the app; the outgoing one fades out silently
      const isLive = () => this.decks[this.live] === deck;
      audio.addEventListener("ended", () => {
        if (!isLive()) return;
        this.publish();
        this.emit("onEnded", { generation: this.generation });
      });
      audio.addEventListener("play", () => isLive() && this.startTimer());
      audio.addEventListener("pause", () => {
        if (!isLive()) return;
        this.stopTimer();
        this.publish();
      });
      audio.addEventListener("error", () => {
        if (isLive() && audio.getAttribute("src")) this.emit("onError", { message: audio.error?.message || "audio error" });
      });
      this.decks.push(deck);
    }
  }

  private get audio(): HTMLAudioElement | null {
    return this.decks[this.live]?.audio ?? null;
  }

  private get spare(): Deck | null {
    return this.decks[1 - this.live] ?? null;
  }

  private graph() {
    if (this.context || !this.decks.length) return;
    const context = new AudioContext();
    this.dry = context.createGain();
    this.wet = context.createGain();
    this.convolver = context.createConvolver();
    this.convolver.buffer = impulse(context, this.reverbRoom, this.reverbDecay);
    this.eq = EQ_BANDS.map((frequency, i) => {
      const filter = context.createBiquadFilter();
      filter.type = i === 0 ? "lowshelf" : i === EQ_BANDS.length - 1 ? "highshelf" : "peaking";
      filter.frequency.value = frequency;
      filter.Q.value = 1.1;
      return filter;
    });
    for (let i = 1; i < this.eq.length; i++) this.eq[i - 1].connect(this.eq[i]);
    const last = this.eq[this.eq.length - 1];
    this.master = context.createGain();
    this.master.gain.value = this.vol;
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.84;
    this.freqBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.master.connect(this.analyser);
    this.analyser.connect(context.destination);
    last.connect(this.dry).connect(this.master);
    last.connect(this.convolver).connect(this.wet).connect(this.master);
    // from here the master gain carries the volume, the elements stay at full
    for (const { audio } of this.decks) audio.volume = 1;
    this.decks.forEach((deck, i) => {
      deck.gain = context.createGain();
      deck.gain.gain.value = i === this.live ? 1 : 0;
      context.createMediaElementSource(deck.audio).connect(deck.gain).connect(this.eq[0]);
    });
    this.context = context;
    this.applyEq();
    this.applyReverb();
  }

  /** output volume 0..1 (the pc player bar's slider) */
  setVolume(volume: number) {
    this.vol = Math.max(0, Math.min(1, volume));
    if (this.master) this.master.gain.value = this.vol;
    else for (const { audio } of this.decks) audio.volume = this.vol;
  }

  /** live normalized frequency spectrum levels (0..1) for the pc studio visualizer */
  getFrequencyLevels(bars = 18): number[] | null {
    if (!this.analyser || !this.freqBins) return null;
    this.analyser.getByteFrequencyData(this.freqBins);
    const out: number[] = new Array(bars);
    const maxBin = Math.min(this.freqBins.length - 1, 30);
    for (let i = 0; i < bars; i++) {
      const idx = Math.min(maxBin, Math.floor((i / bars) * maxBin) + 1);
      out[i] = this.freqBins[idx]! / 255;
    }
    return out;
  }

  private applyReverb() {
    const mix = this.reverbMix / 100;
    if (this.dry) this.dry.gain.value = 1 - mix * 0.45;
    if (this.wet) this.wet.gain.value = mix * 1.1;
  }

  private applyRate() {
    // linked speed + pitch ("slowed") is what the browser can do: let pitch follow
    const linked = Math.abs(1200 * Math.log2(this.rate) - this.pitchCents) < 1;
    for (const { audio } of this.decks) {
      audio.playbackRate = this.rate;
      audio.preservesPitch = !linked;
    }
  }

  /** stop any blend in progress: the live deck at full volume, the other one silent */
  private settle() {
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    this.fadeTimer = null;
    this.decks.forEach((deck, i) => {
      if (deck.gain) {
        deck.gain.gain.cancelScheduledValues(0);
        deck.gain.gain.value = i === this.live ? 1 : 0;
      }
      if (i !== this.live) deck.audio.pause();
    });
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

  private open(audio: HTMLAudioElement, uri: string, generation: number) {
    audio.src = uri;
    this.applyRate();
    return new Promise<void>((resolve, reject) => {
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
    }).then(() => generation === this.generation);
  }

  async load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number> {
    const audio = this.audio;
    if (!audio) return 0;
    this.generation += 1;
    const generation = this.generation;
    this.settle();
    if (!(await this.open(audio, source.uri, generation))) return -1;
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
    // pausing in the middle of a blend finishes it: the new song is the one that stays
    this.settle();
    this.audio?.pause();
  }

  async toggle() {
    if (this.audio?.paused) await this.play();
    else await this.pause();
  }

  async stop() {
    this.settle();
    for (const { audio } of this.decks) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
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

  /** reshape the hall convolver impulse response in real time (roomSize: 0.6..6.0s, decay: 0.8..5.0) */
  setReverbShape(roomSize: number, decay: number) {
    const nextRoom = Math.max(0.6, Math.min(6.0, roomSize));
    const nextDecay = Math.max(0.8, Math.min(5.0, decay));
    if (Math.abs(nextRoom - this.reverbRoom) < 0.05 && Math.abs(nextDecay - this.reverbDecay) < 0.05) return;
    this.reverbRoom = nextRoom;
    this.reverbDecay = nextDecay;
    if (this.context && this.convolver) {
      this.convolver.buffer = impulse(this.context, this.reverbRoom, this.reverbDecay);
    }
  }

  private applyEq() {
    this.eq.forEach((filter, i) => (filter.gain.value = this.eqOn ? this.eqGains[i] ?? 0 : 0));
  }

  async setEqualizer(enabled: boolean, gains: number[]) {
    this.eqOn = enabled;
    this.eqGains = gains;
    this.applyEq();
  }

  // the mix: the next song starts on the spare deck at silence, then an equal-power
  // curve swaps the volumes over `seconds`; the old deck stops when it is silent
  async crossfadeTo(source: EchoSource, seconds: number) {
    this.graph();
    const spare = this.spare;
    const outgoing = this.decks[this.live];
    const context = this.context;
    if (!spare || !outgoing?.gain || !spare.gain || !context || seconds <= 0) return this.load(source, 0, true);
    this.generation += 1;
    const generation = this.generation;
    if (!(await this.open(spare.audio, source.uri, generation))) return -1;
    // the app asks early so the stream has time to open; hold the ready song until only
    // `seconds` of the old one are left, so none of its ending is lost
    const remaining = () => (outgoing.audio.duration - outgoing.audio.currentTime) / (outgoing.audio.playbackRate || 1);
    while (Number.isFinite(remaining()) && !outgoing.audio.paused && remaining() > seconds + 0.2) {
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (generation !== this.generation) return -1;
    }
    await context.resume();
    spare.audio.currentTime = 0;

    const left = outgoing.audio.paused
      ? 0
      : (outgoing.audio.duration - outgoing.audio.currentTime) / (outgoing.audio.playbackRate || 1);

    // If the outgoing track already ended (or has <0.4s left), hand off immediately without dead air
    if (!Number.isFinite(left) || left <= 0.4) {
      const now = context.currentTime;
      outgoing.gain.gain.cancelScheduledValues(now);
      outgoing.gain.gain.setValueAtTime(0, now);
      outgoing.audio.pause();
      spare.gain.gain.cancelScheduledValues(now);
      spare.gain.gain.setValueAtTime(1, now);
      await spare.audio.play();
      if (generation !== this.generation) {
        spare.audio.pause();
        return -1;
      }
      this.live = 1 - this.live;
      this.startTimer();
      return spare.audio.duration || 0;
    }

    const fadeDur = Math.max(0.4, Math.min(seconds, left - 0.1));
    const nowStart = context.currentTime;
    spare.gain.gain.cancelScheduledValues(nowStart);
    spare.gain.gain.setValueAtTime(0, nowStart);
    await spare.audio.play();
    if (generation !== this.generation) {
      spare.audio.pause();
      return -1;
    }

    const steps = 64;
    const fadeIn = new Float32Array(steps);
    const fadeOut = new Float32Array(steps);
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      fadeIn[i] = Math.sin((t * Math.PI) / 2);
      fadeOut[i] = Math.cos((t * Math.PI) / 2);
    }

    const now = context.currentTime + 0.02;
    const from = Math.max(0.01, outgoing.gain.gain.value || 1);
    outgoing.gain.gain.cancelScheduledValues(now);
    spare.gain.gain.cancelScheduledValues(now);
    try {
      outgoing.gain.gain.setValueCurveAtTime(fadeOut.map((v) => v * from), now, fadeDur);
      spare.gain.gain.setValueCurveAtTime(fadeIn, now, fadeDur);
    } catch {
      outgoing.gain.gain.setValueAtTime(from, now);
      outgoing.gain.gain.linearRampToValueAtTime(0.0001, now + fadeDur);
      spare.gain.gain.setValueAtTime(0.0001, now);
      spare.gain.gain.linearRampToValueAtTime(1, now + fadeDur);
    }

    // the app follows the new song from now on
    this.live = 1 - this.live;
    this.startTimer();
    this.fadeTimer = setTimeout(() => {
      this.fadeTimer = null;
      outgoing.audio.pause();
      if (outgoing.gain && this.context) {
        outgoing.gain.gain.cancelScheduledValues(this.context.currentTime);
        outgoing.gain.gain.setValueAtTime(0, this.context.currentTime);
      }
    }, fadeDur * 1000 + 180);
    return spare.audio.duration || 0;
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
