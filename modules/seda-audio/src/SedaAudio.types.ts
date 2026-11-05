export interface SedaSource {
  uri: string;
  /** stable cache name (the video id); stream urls change every few hours */
  cacheKey?: string;
  headers?: Record<string, string>;
}

export interface SedaState {
  position: number;
  duration: number;
  playing: boolean;
  generation: number;
}

export interface SedaNowPlaying {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
}

export type SedaRemoteAction = "next" | "previous";

export type SedaEvents = {
  onState: (state: SedaState) => void;
  onEnded: (event: { generation: number }) => void;
  onRemote: (event: { action: SedaRemoteAction }) => void;
  onError: (event: { message: string }) => void;
};

/** AVAudioUnitReverbPreset raw values */
export const ReverbPreset = {
  smallRoom: 0,
  mediumRoom: 1,
  largeRoom: 2,
  mediumHall: 3,
  largeHall: 4,
  plate: 5,
  mediumChamber: 6,
  largeChamber: 7,
  cathedral: 8,
  largeRoom2: 9,
  mediumHall2: 10,
  mediumHall3: 11,
  largeHall2: 12,
} as const;

export interface SedaAudioApi {
  load(source: SedaSource, startAt: number, autoplay: boolean): Promise<number>;
  preload(source: SedaSource): Promise<string>;
  play(): Promise<void>;
  pause(): Promise<void>;
  toggle(): Promise<void>;
  stop(): Promise<void>;
  seek(seconds: number): Promise<void>;
  setRate(rate: number): Promise<void>;
  setPitch(cents: number): Promise<void>;
  setReverb(mix: number, preset: number): Promise<void>;
  setNowPlaying(info: SedaNowPlaying): Promise<void>;
  getState(): Promise<SedaState>;
  addListener<K extends keyof SedaEvents>(event: K, listener: SedaEvents[K]): { remove(): void };
}
