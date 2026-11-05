import { requireNativeModule } from "expo-modules-core";
import type { SedaAudioApi } from "./SedaAudio.types";

// ios: modules/seda-audio/ios (AVAudioEngine)
export default requireNativeModule<SedaAudioApi>("SedaAudio");
