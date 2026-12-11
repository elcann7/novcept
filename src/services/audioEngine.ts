// Dual-Backend Mobile Audio Engine:
// 1. Primary (iOS IPA / Dev Build): Custom native Swift `NovceptAudio` (AVAudioEngine)
//    -> Real-time AVAudioUnitReverb (Hall/Cathedral/Room/Plate/Small + 0-100% Wet Mix),
//       10-Band AVAudioUnitEQ, Linked Vinyl Varispeed + Independent Semitone Pitch,
//       Sample-accurate duration (zero 2x bug), and full MPRemoteCommandCenter Lock Screen controls.
// 2. Fallback (Expo Go preview): `expo-audio` with background playback, Lock Screen info & varispeed.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from "expo-audio";
import { NovceptNativeAudio } from "../../modules/novcept-audio";
import type { Track } from "../types/music";

export interface AudioCallbacks {
  onState: (snap: { position: number; duration: number; playing: boolean; buffering: boolean }) => void;
  onEnded: () => void;
  onError: (msg: string) => void;
  onRemoteCommand?: (ev: { command: string; position?: number }) => void;
}

export const isNativeDspAvailable = (): boolean => Boolean(NovceptNativeAudio);

class MobileAudioEngine {
  private player: AudioPlayer | null = null;
  private cb: AudioCallbacks | null = null;
  private audioModeReady = false;
  private nativeListenersBound = false;
  private playing = false;

  private rate = 1;
  private linked = true;
  private semitones = 0;
  private reverbMix = 0;
  private reverbRoom = 3.2;
  private reverbDecay = 2.4;
  private eqOn = false;
  private eqGains = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  private volume = 1;
  private finishedGuard = false;

  bind(cb: AudioCallbacks) {
    this.cb = cb;
    this.bindNativeListeners();
  }

  private bindNativeListeners() {
    if (!NovceptNativeAudio || this.nativeListenersBound) return;
    this.nativeListenersBound = true;

    NovceptNativeAudio.addListener("onStatus", (ev) => {
      this.playing = Boolean(ev.playing);
      this.cb?.onState({
        position: Number.isFinite(ev.position) ? ev.position : 0,
        duration: Number.isFinite(ev.duration) ? ev.duration : 0,
        playing: Boolean(ev.playing),
        buffering: Boolean(ev.buffering),
      });
    });

    NovceptNativeAudio.addListener("onEnded", () => {
      if (!this.finishedGuard) {
        this.finishedGuard = true;
        this.playing = false;
        this.cb?.onEnded();
      }
    });

    NovceptNativeAudio.addListener("onRemoteCommand", (ev) => {
      this.cb?.onRemoteCommand?.(ev);
    });
  }

  private async ensureAudioMode() {
    if (this.audioModeReady) return;
    this.audioModeReady = true;
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: "doNotMix",
      });
    } catch {
      // ignore on web or unsupported platforms
    }
  }

  private ensureFallbackPlayer(): AudioPlayer {
    if (!this.player) {
      this.player = createAudioPlayer(null, {
        updateInterval: 250,
        keepAudioSessionActive: true,
      });
      this.player.addListener("playbackStatusUpdate", (status: AudioStatus) => {
        if (!status) return;
        this.playing = Boolean(status.playing);
        this.cb?.onState({
          position: Number.isFinite(status.currentTime) ? status.currentTime : 0,
          duration: Number.isFinite(status.duration) ? status.duration : 0,
          playing: Boolean(status.playing),
          buffering: Boolean(status.isBuffering),
        });
        if (status.didJustFinish && !this.finishedGuard) {
          this.finishedGuard = true;
          this.cb?.onEnded();
        }
      });
    }
    return this.player;
  }

  async load(
    uri: string,
    opts: { startAt?: number; autoplay?: boolean; track?: Track; headers?: Record<string, string> } = {},
  ): Promise<number> {
    this.finishedGuard = false;

    if (NovceptNativeAudio) {
      this.bindNativeListeners();
      NovceptNativeAudio.setVolume(this.volume);
      NovceptNativeAudio.setSpeedAndPitch(this.rate, this.linked, this.semitones);
      NovceptNativeAudio.setReverb(this.reverbMix, this.reverbRoom, this.reverbDecay);
      NovceptNativeAudio.setEqualizer(this.eqOn, this.eqGains);

      const dur = await NovceptNativeAudio.load(
        uri,
        opts.startAt ?? 0,
        opts.autoplay !== false,
        opts.track?.title || "Novcept",
        opts.track?.artist || "",
        opts.track?.album || "Novcept",
        opts.track?.artwork || null,
        opts.headers?.["User-Agent"] || null,
      );
      if (dur < 0) return 0; // superseded by newer load
      return dur || opts.track?.durationS || 0;
    }

    await this.ensureAudioMode();
    const player = this.ensureFallbackPlayer();
    const source = opts.headers && /^https?:\/\//i.test(uri) ? { uri, headers: opts.headers } : { uri };
    player.replace(source);
    player.volume = this.volume;
    this.applyFallbackRate();

    if (opts.track) {
      try {
        player.setActiveForLockScreen(
          true,
          {
            title: opts.track.title,
            artist: opts.track.artist,
            albumTitle: opts.track.album || "Novcept",
            artworkUrl: opts.track.artwork || undefined,
          },
          { showSeekBackward: false, showSeekForward: false },
        );
      } catch {
        // lock screen API is native-only
      }
    }

    if (opts.startAt && opts.startAt > 0.5) {
      setTimeout(() => {
        void player.seekTo(opts.startAt!).catch(() => {});
      }, 320);
    }

    if (opts.autoplay !== false) {
      player.play();
    }
    return opts.track?.durationS || 0;
  }

  play() {
    this.finishedGuard = false;
    if (NovceptNativeAudio) {
      NovceptNativeAudio.play();
      return;
    }
    this.player?.play();
  }

  pause() {
    if (NovceptNativeAudio) {
      NovceptNativeAudio.pause();
      return;
    }
    this.player?.pause();
  }

  toggle() {
    if (NovceptNativeAudio) {
      if (this.playing) NovceptNativeAudio.pause();
      else {
        this.finishedGuard = false;
        NovceptNativeAudio.play();
      }
      return;
    }
    if (!this.player) return;
    if (this.player.playing) this.player.pause();
    else {
      this.finishedGuard = false;
      this.player.play();
    }
  }

  seek(sec: number) {
    this.finishedGuard = false;
    const clamped = Math.max(0, sec);
    if (NovceptNativeAudio) {
      NovceptNativeAudio.seek(clamped);
      return;
    }
    if (!this.player) return;
    void this.player.seekTo(clamped).catch(() => {});
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (NovceptNativeAudio) {
      NovceptNativeAudio.setVolume(this.volume);
      return;
    }
    if (this.player) this.player.volume = this.volume;
  }

  setRate(rate: number, linked: boolean, semitones = 0) {
    this.rate = Math.max(0.5, Math.min(1.5, rate));
    this.linked = linked;
    this.semitones = Math.max(-12, Math.min(12, semitones));
    if (NovceptNativeAudio) {
      NovceptNativeAudio.setSpeedAndPitch(this.rate, this.linked, this.semitones);
      return;
    }
    this.applyFallbackRate();
  }

  setReverb(wetMixPercent: number, roomSize = this.reverbRoom, decay = this.reverbDecay) {
    this.reverbMix = Math.max(0, Math.min(100, wetMixPercent));
    this.reverbRoom = Math.max(0.6, Math.min(6.0, roomSize));
    this.reverbDecay = Math.max(0.8, Math.min(5.0, decay));
    if (NovceptNativeAudio) {
      NovceptNativeAudio.setReverb(this.reverbMix, this.reverbRoom, this.reverbDecay);
    }
  }

  setEqualizer(enabled: boolean, gains: number[]) {
    this.eqOn = enabled;
    this.eqGains = Array.from({ length: 10 }, (_, i) => Math.max(-12, Math.min(12, Number(gains[i] ?? 0))));
    if (NovceptNativeAudio) {
      NovceptNativeAudio.setEqualizer(this.eqOn, this.eqGains);
    }
  }

  prefetch(uri: string, headers?: Record<string, string>) {
    if (!uri || !NovceptNativeAudio?.prefetch) return;
    try {
      NovceptNativeAudio.prefetch(uri, headers?.["User-Agent"] || null);
    } catch {
      // ignore if native module doesn't implement prefetch
    }
  }

  private applyFallbackRate() {
    if (!this.player) return;
    try {
      this.player.shouldCorrectPitch = !this.linked;
      this.player.setPlaybackRate(this.rate, "high");
    } catch {
      try {
        this.player.playbackRate = this.rate;
      } catch {
        // ignore
      }
    }
  }
}

export const audioEngine = new MobileAudioEngine();
