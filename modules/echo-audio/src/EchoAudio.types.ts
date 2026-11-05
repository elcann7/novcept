export interface EchoSource {
  uri: string;
  /** stable cache name (the video id); stream urls change every few hours */
  cacheKey?: string;
  headers?: Record<string, string>;
}

export interface EchoState {
  position: number;
  duration: number;
  playing: boolean;
  generation: number;
}

export interface EchoNowPlaying {
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
}

export type EchoRemoteAction = "next" | "previous";

export type EchoEvents = {
  onState: (state: EchoState) => void;
  onEnded: (event: { generation: number }) => void;
  onRemote: (event: { action: EchoRemoteAction }) => void;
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

export interface EchoAudioApi {
  /** what this engine can do: the expo go stand-in has no reverb / separate pitch */
  readonly capabilities: { reverb: boolean; pitch: boolean };
  load(source: EchoSource, startAt: number, autoplay: boolean): Promise<number>;
  preload(source: EchoSource): Promise<string>;
  play(): Promise<void>;
  pause(): Promise<void>;
  toggle(): Promise<void>;
  stop(): Promise<void>;
  seek(seconds: number): Promise<void>;
  setRate(rate: number): Promise<void>;
  setPitch(cents: number): Promise<void>;
  setReverb(mix: number, preset: number): Promise<void>;
  setNowPlaying(info: EchoNowPlaying): Promise<void>;
  getState(): Promise<EchoState>;
  addListener<K extends keyof EchoEvents>(event: K, listener: EchoEvents[K]): { remove(): void };
}
