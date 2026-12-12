import { requireOptionalNativeModule, type EventSubscription } from "expo-modules-core";

export interface NovceptNativeAudioModule {
  load(
    uri: string,
    startAt: number,
    autoplay: boolean,
    title: string,
    artist: string,
    album: string,
    artworkUrl: string | null,
    userAgent: string | null,
  ): Promise<number>;
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  setVolume(volume: number): void;
  setSpeedAndPitch(rate: number, linked: boolean, semitones: number): void;
  setReverb(wetMixPercent: number, roomSize: number, decay: number): void;
  setEqualizer(enabled: boolean, gains: number[]): void;
  prefetch?(uri: string, userAgent: string | null): void;
  downloadApk?(url: string, expectedSize: number): Promise<string>;
  cancelApkDownload?(): void;
  installApk?(filePath: string): boolean;
  addListener(eventName: "onStatus", listener: (ev: { position: number; duration: number; playing: boolean; buffering: boolean }) => void): EventSubscription;
  addListener(eventName: "onEnded", listener: () => void): EventSubscription;
  addListener(eventName: "onRemoteCommand", listener: (ev: { command: string; position?: number }) => void): EventSubscription;
  addListener(
    eventName: "onUpdateProgress",
    listener: (ev: { receivedBytes: number; totalBytes: number; percent: number }) => void,
  ): EventSubscription;
}

export const NovceptNativeAudio: NovceptNativeAudioModule | null =
  requireOptionalNativeModule<NovceptNativeAudioModule>("NovceptAudio");
