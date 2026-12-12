export interface Track {
  id: string;
  deezerId?: number;
  videoId?: string;
  title: string;
  artist: string;
  artistId?: string;
  album?: string;
  albumId?: string;
  artwork: string;
  durationS: number;
  previewUrl?: string;
  explicit?: boolean;
  localPath?: string;
  isLocal?: boolean;
  cached?: boolean;
}

export interface Album {
  id: string;
  deezerId?: number;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  nbTracks?: number;
  releaseDate?: string;
}

export interface Artist {
  id: string;
  deezerId?: number;
  name: string;
  artwork: string;
  fans?: number;
  albumsCount?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  cover?: string;
  tracks: Track[];
  pinned?: boolean;
  isPublic?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SharedPlaylistData {
  id: string;
  name: string;
  description: string;
  cover?: string;
  tracks: Track[];
  ownerName: string;
  ownerHandle: string;
  ownerAvatar?: string | null;
  updatedAt: number;
}

export interface Mix {
  id: string;
  num: string;
  title: string;
  subtitle: string;
  rgb: string;
  tracks: Track[];
}

export interface LyricLine {
  timeS: number;
  text: string;
}

export interface LyricsData {
  synced: LyricLine[] | null;
  plain: string | null;
  instrumental: boolean;
}

export interface PeakWindow {
  start: number;
  end: number;
  source: "heatmap" | "chorus" | "fallback";
}

export type ReverbPreset = "hall" | "cathedral" | "room" | "plate" | "small";

export interface EffectsState {
  rate: number;
  linked: boolean;
  semitones: number;
  reverb: number;
  reverbRoom: number;
  reverbDecay: number;
  reverbPreset?: ReverbPreset;
  eqOn: boolean;
  eq: number[];
  keepAcrossTracks: boolean;
}

export interface CachedTrackEntry extends Track {
  bytes: number;
  cachedAt: number;
  cacheKey: string;
  fileUri: string;
}

export interface DownloadedTrackEntry extends Track {
  bytes: number;
  downloadedAt: number;
  downloadKey: string;
  fileUri: string;
}

export interface PlayLogEntry {
  trackId: string;
  title: string;
  artist: string;
  artistId?: string;
  artwork: string;
  durationS: number;
  playedMs: number;
  at: number;
}

export interface HomeCatalog {
  topTracks: Track[];
  topAlbums: Album[];
  topArtists: Artist[];
  indie: Track[];
  night: Track[];
  synth: Track[];
  alt: Track[];
}

export type AuthProvider = "google" | "discord" | "email";
export type ThemeSurface = "obsidian" | "graphite" | "midnight";
export type RowDensity = "comfortable" | "compact";
export type AudioQuality = "high" | "standard";
export type CacheMode = "off" | "favorites" | "all";

export interface ProfileSections {
  anthem: boolean;
  activity: boolean;
  topSongs: boolean;
  topArtists: boolean;
  playlists: boolean;
  recent: boolean;
}
export type ProfileSectionKey = keyof ProfileSections;

export interface TastePrefs {
  genres: string[];
  artists: string[];
}

export interface AuthUser {
  id: string;
  email?: string;
  name?: string;
  avatarUrl?: string;
}

export type TabKey = "home" | "search" | "library" | "profile";

export type RouteView =
  | { name: "home" }
  | { name: "search"; initialQuery?: string }
  | { name: "library" }
  | { name: "liked" }
  | { name: "cached" }
  | { name: "downloads" }
  | { name: "playlist"; id: string }
  | { name: "sharedPlaylist"; id: string }
  | { name: "mix"; id: string }
  | { name: "album"; id: string; album?: Album }
  | { name: "artist"; id: string; artist?: Artist }
  | { name: "profile" }
  | { name: "settings" };
