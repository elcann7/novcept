import { requireOptionalNativeModule } from "expo-modules-core";
import type { EchoAudioApi } from "./EchoAudio.types";
import ExpoGoAudio from "./ExpoGoAudio";

// ios build: the native engine in modules/echo-audio/ios (AVAudioEngine, reverb).
// expo go has no custom native code, so it falls back to expo-audio.
type NativeEchoAudio = Omit<EchoAudioApi, "capabilities">;
const native = requireOptionalNativeModule<NativeEchoAudio>("EchoAudio");

function wrap(module: NativeEchoAudio): EchoAudioApi {
  return {
    capabilities: { reverb: true, pitch: true, equalizer: true, crossfade: true },
    load: (source, startAt, autoplay) => module.load(source, startAt, autoplay),
    preload: (source) => module.preload(source),
    play: () => module.play(),
    pause: () => module.pause(),
    toggle: () => module.toggle(),
    stop: () => module.stop(),
    seek: (seconds) => module.seek(seconds),
    setRate: (rate) => module.setRate(rate),
    setPitch: (cents) => module.setPitch(cents),
    setReverb: (mix, preset) => module.setReverb(mix, preset),
    setNowPlaying: (info) => module.setNowPlaying(info),
    crossfadeTo: (source, seconds) => module.crossfadeTo(source, seconds),
    setEqualizer: (enabled, gains) => module.setEqualizer(enabled, gains),
    getState: () => module.getState(),
    addListener: (event, listener) => module.addListener(event, listener),
  };
}

const EchoAudio: EchoAudioApi = native ? wrap(native) : ExpoGoAudio;

export default EchoAudio;
