// Unified Novcept-Mobile Zustand Store (exact functional mirror of Novcept-PC):
// Playback (expo-audio + Lock Screen + Speed/Pitch FX + Best Parts + Synced Lyrics),
// Navigation (4 bottom tabs + back stack), Library, Playlists, Offline Downloads & Smart Cache,
// Listening Stats, Profile Showcase, Settings, Action Sheet, and Bidirectional Supabase Cloud Sync.
import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import * as Haptics from "expo-haptics";
import type {
  Artist,
  AudioQuality,
  AuthProvider,
  AuthUser,
  CacheMode,
  CachedTrackEntry,
  DownloadedTrackEntry,
  EffectsState,
  HomeCatalog,
  LyricsData,
  Mix,
  PeakWindow,
  PlayLogEntry,
  Playlist,
  ProfileSectionKey,
  ProfileSections,
  RouteView,
  RowDensity,
  SharedPlaylistData,
  TabKey,
  ThemeSurface,
  Track,
} from "../types/music";
import { getStringSync, setStringAsync } from "../services/storage";
import { audioEngine, isNativeDspAvailable } from "../services/audioEngine";
import { fetchHomeCatalog, fetchRadioTracks } from "../services/catalog";
import { invalidateVideoStreamCache, resolveTrackStream, warmStreamClient } from "../services/stream";
import {
  backgroundCacheTrack,
  clearAudioCache,
  clearDownloadedTracks,
  deleteCachedTrack,
  deleteDownloadedTrack,
  downloadTrackOffline,
  getOfflineUri,
  listCachedTracks,
  listDownloadedTracks,
} from "../services/offline";
import { detectBestPart, loadTrackLyrics } from "../services/lyrics";
import { artistKey, buildTaste, generateWave } from "../services/wave";
import {
  getSession,
  onAuthChange,
  providersFromSupabase,
  rememberHandleEmail,
  signOut as supabaseSignOut,
  userFromSupabase,
} from "../services/supabase";
import { clearCloudPlays, playlistCloudId, publishPlaylistForShare, runCloudSync } from "../services/cloudSync";

export const DEFAULT_EFFECTS: EffectsState = {
  rate: 1,
  linked: true,
  semitones: 0,
  reverb: 0,
  reverbRoom: 3.2,
  reverbDecay: 2.4,
  eqOn: false,
  eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  keepAcrossTracks: false,
};

export const DEFAULT_PROFILE_SECTIONS: ProfileSections = {
  anthem: true,
  activity: true,
  topSongs: true,
  topArtists: true,
  playlists: true,
  recent: true,
};

export interface ActionSheetItem {
  label: string;
  danger?: boolean;
  onSelect: () => void;
}

interface PersistedData {
  liked: Track[];
  tasteLiked?: Track[];
  disliked?: Track[];
  recent: Track[];
  playlists: Playlist[];
  playLog: PlayLogEntry[];
  searchHistory: string[];
  displayName: string;
  handle: string;
  profileAvatar?: string | null;
  profileBanner?: string | null;
  profileBio?: string;
  autoplay: boolean;
  bestParts: boolean;
  waveDiscovery: "familiar" | "balanced" | "fresh";
  waveMood: string;
  lyricsSize: "small" | "medium" | "large";
  effects: EffectsState;
  customEq?: number[];
  themeSurface?: ThemeSurface;
  ambientGlow?: number;
  rowDensity?: RowDensity;
  audioQuality?: AudioQuality;
  cloudSync?: boolean;
  cacheCapMb?: number;
  cacheMode?: CacheMode;
  pinnedTrack?: Track | null;
  pinnedArtists?: Artist[];
  profileSections?: Partial<ProfileSections>;
  onboardingDone?: boolean;
  tasteGenres?: string[];
  tasteArtists?: string[];
  deletedLikes?: Record<string, number>;
  deletedPlaylists?: Record<string, number>;
  profileUpdatedAt?: number;
  historyClearedAt?: number;
  lastSignedInUid?: string | null;
}

export type SettingsPatch = Partial<
  Pick<
    AppState,
    | "displayName"
    | "handle"
    | "autoplay"
    | "lyricsSize"
    | "profileBio"
    | "themeSurface"
    | "ambientGlow"
    | "rowDensity"
    | "audioQuality"
    | "cloudSync"
    | "cacheCapMb"
    | "cacheMode"
    | "bestParts"
  >
>;

const STORAGE_KEY = "novcept.mobile.v3.state";

function loadPersisted(): Partial<PersistedData> {
  try {
    const raw = getStringSync(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PersistedData>) : {};
  } catch {
    return {};
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;

function savePersisted(getState: () => AppState) {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const s = getState();
      const payload: PersistedData = {
        liked: s.liked.slice(0, 500),
        tasteLiked: s.tasteLiked.slice(0, 300),
        disliked: s.disliked.slice(0, 300),
        recent: s.recent.slice(0, 60),
        playlists: s.playlists.slice(0, 100),
        playLog: s.playLog.slice(0, 1000),
        searchHistory: s.searchHistory.slice(0, 15),
        displayName: s.displayName,
        handle: s.handle,
        profileAvatar: s.profileAvatar,
        profileBanner: s.profileBanner,
        profileBio: s.profileBio,
        autoplay: s.autoplay,
        bestParts: s.bestParts,
        waveDiscovery: s.waveDiscovery,
        waveMood: s.waveMood,
        lyricsSize: s.lyricsSize,
        effects: s.effects,
        customEq: s.customEq,
        themeSurface: s.themeSurface,
        ambientGlow: s.ambientGlow,
        rowDensity: s.rowDensity,
        audioQuality: s.audioQuality,
        cloudSync: s.cloudSync,
        cacheCapMb: s.cacheCapMb,
        cacheMode: s.cacheMode,
        pinnedTrack: s.pinnedTrack,
        pinnedArtists: s.pinnedArtists,
        profileSections: s.profileSections,
        onboardingDone: s.onboardingDone,
        tasteGenres: s.tasteGenres,
        tasteArtists: s.tasteArtists,
        deletedLikes: s.deletedLikes,
        deletedPlaylists: s.deletedPlaylists,
        profileUpdatedAt: s.profileUpdatedAt,
        historyClearedAt: s.historyClearedAt,
        lastSignedInUid: s.lastSignedInUid,
      };
      setStringAsync(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, 450);
}

function sanitizePlayLog(list: PlayLogEntry[]): PlayLogEntry[] {
  const seen = new Set<string>();
  const out: PlayLogEntry[] = [];
  for (const e of list) {
    if (!e?.trackId || (e.playedMs || 0) < 12_000) continue;
    const key = `${e.trackId}|${Math.floor((e.at || 0) / 60_000)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const maxMs = Math.max(30, e.durationS || 240) * 1000;
    out.push({ ...e, playedMs: Math.min(e.playedMs, maxMs) });
  }
  return out.slice(0, 1000);
}

function dedupeTracks(list: Track[]): Track[] {
  const seen = new Set<string>();
  const sig = new Set<string>();
  return list.filter((t) => {
    if (!t?.id || seen.has(t.id)) return false;
    const key = `${t.title.toLowerCase().replace(/\s+/g, " ").trim()}|${artistKey(t.artist)}`;
    if (sig.has(key)) return false;
    seen.add(t.id);
    sig.add(key);
    return true;
  });
}

function buildMixes(
  cat: HomeCatalog,
  liked: Track[] = [],
  disliked: Track[] = [],
  playLog: PlayLogEntry[] = [],
  tasteArtists: string[] = [],
  tasteLiked: Track[] = [],
): Mix[] {
  const taste = buildTaste(liked, [], playLog, tasteArtists, disliked, tasteLiked);
  const allowed = (t: Track) =>
    !taste.dislikedIds.has(t.id) && !taste.dislikedArtists.has(artistKey(t.artist));
  const tasteTier = (t: Track) => {
    const score = (taste.likedIds.has(t.id) ? 6 : 0) + Math.max(0, taste.artistScore.get(artistKey(t.artist)) ?? 0);
    return score >= 6 ? 3 : score >= 3 ? 2 : score > 0 ? 1 : 0;
  };
  const curate = (pool: Track[], max = 18): Track[] => {
    const clean = dedupeTracks(pool).filter(allowed);
    return clean
      .map((t, idx) => ({ t, idx, tier: tasteTier(t) }))
      .sort((a, b) => b.tier - a.tier || a.idx - b.idx)
      .map((x) => x.t)
      .slice(0, max);
  };

  const allCat = dedupeTracks([...cat.indie, ...cat.night, ...cat.alt, ...cat.synth, ...cat.topTracks]).filter(allowed);
  const likedArtistMatches = allCat.filter(
    (t) => !taste.likedIds.has(t.id) && (taste.artistScore.get(artistKey(t.artist)) ?? 0) > 0,
  );
  const positiveSeeds = dedupeTracks([...tasteLiked, ...liked]).filter(allowed);
  const mix1Seed: Track[] = [];
  if (positiveSeeds.length > 0) {
    const picks = positiveSeeds.slice(0, 8);
    const matches = likedArtistMatches.slice(0, 10);
    const len = Math.max(picks.length, matches.length);
    for (let i = 0; i < len; i++) {
      if (picks[i]) mix1Seed.push(picks[i]!);
      if (matches[i]) mix1Seed.push(matches[i]!);
    }
  }

  const defs = [
    {
      id: "mix-1",
      num: "01",
      title: "Daily Mix 1",
      rgb: "204, 86, 82",
      tracks: curate([...mix1Seed, ...cat.indie.slice(0, 10), ...cat.topTracks.slice(0, 6)]),
    },
    {
      id: "mix-2",
      num: "02",
      title: "Daily Mix 2",
      rgb: "164, 96, 194",
      tracks: curate([...cat.night.slice(0, 12), ...positiveSeeds.slice(2, 5), ...cat.topTracks.slice(4, 10)]),
    },
    {
      id: "mix-3",
      num: "03",
      title: "Daily Mix 3",
      rgb: "68, 152, 114",
      tracks: curate([...cat.alt.slice(0, 12), ...positiveSeeds.slice(5, 8), ...cat.night.slice(2, 8)]),
    },
    {
      id: "mix-4",
      num: "04",
      title: "Daily Mix 4",
      rgb: "198, 142, 74",
      tracks: curate([...cat.synth.slice(0, 12), ...cat.topTracks.slice(2, 8)]),
    },
    {
      id: "mix-5",
      num: "05",
      title: "Daily Mix 5",
      rgb: "194, 78, 134",
      tracks: curate([...cat.indie.slice(4, 14), ...cat.alt.slice(2, 8)]),
    },
    {
      id: "mix-6",
      num: "06",
      title: "Daily Mix 6",
      rgb: "74, 128, 198",
      tracks: curate([...cat.topTracks.slice(6, 16), ...cat.night.slice(4, 10)]),
    },
  ];
  return defs
    .filter((d) => d.tracks.length > 0)
    .map((d) => ({
      id: d.id,
      num: d.num,
      title: d.title,
      subtitle: [...new Set(d.tracks.map((t) => t.artist))].slice(0, 3).join(", "),
      rgb: d.rgb,
      tracks: d.tracks,
    }));
}

function hapticLight() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export interface AppState {
  // Navigation
  activeTab: TabKey;
  stack: RouteView[];
  route: RouteView;
  switchTab: (tab: TabKey) => void;
  navigate: (next: RouteView) => void;
  goBack: () => void;

  // Modals / Sheets
  fullscreen: boolean;
  setFullscreen: (on: boolean) => void;
  fxSheetOpen: boolean;
  setFxSheetOpen: (on: boolean) => void;
  waveModalOpen: boolean;
  setWaveModalOpen: (on: boolean) => void;
  createPlaylistModalOpen: boolean;
  setCreatePlaylistModalOpen: (on: boolean) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (on: boolean) => void;
  actionSheet: { open: boolean; title?: string; subtitle?: string; artwork?: string; items: ActionSheetItem[] };
  openActionSheet: (opts: { title?: string; subtitle?: string; artwork?: string; items: ActionSheetItem[] }) => void;
  closeActionSheet: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchHistory: string[];
  addSearchHistory: (q: string) => void;
  toast: string | null;
  showToast: (msg: string, ms?: number) => void;

  // Home Catalog
  catalog: HomeCatalog | null;
  mixes: Mix[];
  catalogLoading: boolean;
  catalogError: string | null;
  loadCatalog: (force?: boolean) => Promise<void>;

  // Taste Onboarding
  onboardingDone: boolean;
  onboardingOpen: boolean;
  tasteGenres: string[];
  tasteArtists: string[];
  setOnboardingOpen: (on: boolean) => void;
  saveTastePreferences: (genres: string[], artists: string[]) => void;
  skipOnboarding: () => void;

  // Offline Downloads & Cache
  downloadedTracks: DownloadedTrackEntry[];
  downloadsBytes: number;
  downloadingIds: string[];
  refreshDownloadsList: () => Promise<void>;
  downloadTrack: (track: Track) => Promise<void>;
  downloadPlaylist: (tracks: Track[]) => Promise<void>;
  removeDownload: (trackIdOrKey: string) => Promise<void>;
  clearDownloads: () => Promise<void>;

  cachedTracks: CachedTrackEntry[];
  cacheBytes: number;
  refreshCacheList: () => Promise<void>;
  deleteCached: (cacheKey: string) => Promise<void>;
  clearCache: () => Promise<void>;

  // Profile Showcase
  pinnedTrack: Track | null;
  pinnedArtists: Artist[];
  profileSections: ProfileSections;
  setPinnedTrack: (track: Track | null) => void;
  setPinnedArtists: (artists: Artist[]) => void;
  toggleProfileSection: (key: ProfileSectionKey) => void;

  // Player
  queue: Track[];
  queueIndex: number;
  playing: boolean;
  loading: boolean;
  position: number;
  duration: number;
  error: string | null;
  shuffle: boolean;
  repeat: "off" | "all" | "one";
  radio: boolean;
  autoplay: boolean;
  bestParts: boolean;
  peakWindow: PeakWindow | null;
  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  lyricsOffsetS: number;
  effects: EffectsState;
  customEq: number[];
  nativeDspAvailable: boolean;
  saveCustomEq: (eq: number[]) => void;

  playTracks: (tracks: Track[], startIdx?: number, opts?: { radio?: boolean }) => Promise<void>;
  playTrack: (track: Track) => Promise<void>;
  togglePlay: () => void;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seekTo: (sec: number) => void;
  jumpToQueue: (idx: number) => Promise<void>;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (idx: number) => void;
  clearUpcoming: () => void;
  setShuffle: (on: boolean) => void;
  cycleRepeat: () => void;
  setEffects: (patch: Partial<EffectsState>) => void;
  resetEffects: () => void;
  setBestParts: (on: boolean) => void;
  setLyricsOffsetS: (sec: number) => void;

  // Wave
  waveMood: string;
  waveDiscovery: "familiar" | "balanced" | "fresh";
  waveBusy: boolean;
  setWaveDiscovery: (d: "familiar" | "balanced" | "fresh") => void;
  startWave: (moodId?: string) => Promise<void>;

  // Library & Playlists
  liked: Track[];
  /** Pure taste-feedback signals (Thumbs Up / Down) — never modify Liked Songs library */
  tasteLiked: Track[];
  disliked: Track[];
  recent: Track[];
  playlists: Playlist[];
  playLog: PlayLogEntry[];
  toggleLike: (track: Track) => void;
  toggleTasteLike: (track: Track) => void;
  toggleDislike: (track: Track) => void;
  createPlaylist: (opts?: string | { name?: string; description?: string; cover?: string; pinned?: boolean }) => Playlist;
  renamePlaylist: (id: string, name: string, description?: string, cover?: string | null) => void;
  deletePlaylist: (id: string) => void;
  togglePinPlaylist: (id: string) => void;
  sharePlaylist: (id: string) => Promise<{ ok: boolean; url?: string; error?: string }>;
  setPlaylistPublic: (id: string, isPublic: boolean) => Promise<void>;
  saveSharedPlaylist: (shared: SharedPlaylistData) => Playlist;
  importPlaylistFromUrl: (url: string) => Promise<{ ok: boolean; error?: string }>;
  addTrackToPlaylist: (playlistId: string, track: Track) => boolean;
  removeTrackFromPlaylist: (playlistId: string, index: number) => void;

  // Profile & Settings
  displayName: string;
  handle: string;
  profileAvatar: string | null;
  updateProfileAvatar: (avatar: string | null) => void;
  profileBanner: string | null;
  updateProfileBanner: (banner: string | null) => void;
  profileBio: string;
  lyricsSize: "small" | "medium" | "large";
  themeSurface: ThemeSurface;
  ambientGlow: number;
  rowDensity: RowDensity;
  audioQuality: AudioQuality;
  cloudSync: boolean;
  cacheCapMb: number;
  cacheMode: CacheMode;
  updateSettings: (patch: SettingsPatch) => void;
  clearHistory: () => void;

  // Account & Cloud Sync
  authUser: AuthUser | null;
  connectedProviders: AuthProvider[];
  refreshAuthSession: () => Promise<void>;
  applyAuthSession: (session: Session | null) => void;
  signOutAccount: () => Promise<void>;

  syncStatus: "idle" | "syncing" | "synced" | "error";
  lastSyncedAt: number | null;
  syncError: string | null;
  deletedLikes: Record<string, number>;
  deletedPlaylists: Record<string, number>;
  profileUpdatedAt: number;
  historyClearedAt: number;
  lastSignedInUid: string | null;
  syncNow: (silent?: boolean) => Promise<void>;
}

const persisted = loadPersisted();
const initialEffects: EffectsState = {
  ...DEFAULT_EFFECTS,
  ...(persisted.effects || {}),
  eq:
    Array.isArray(persisted.effects?.eq) && persisted.effects.eq.length === 10
      ? persisted.effects.eq
      : [...DEFAULT_EFFECTS.eq],
};
const initialCustomEq: number[] =
  Array.isArray(persisted.customEq) && persisted.customEq.length === 10
    ? persisted.customEq
    : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const waveIds = new Set<string>();

let loadToken = 0;
let endedToken = -1;
let expectedDurationS = 0;
let loggedTrackKey = "";
let listenTrackKey = "";
let activeListenSec = 0;
let lastListenTickMs = 0;
let lastPlayLogSyncSec = 0;
let lastCloudPlaySyncSec = 0;
let loggedEntryAt = 0;
let playLogDirty = false;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let catalogToken = 0;
let syncDebounceTimer: ReturnType<typeof setTimeout> | null = null;

// Native expo-router navigation bridge (registered by app/_layout.tsx)
let routerBridge: {
  switchTab: (tab: TabKey) => void;
  navigate: (next: RouteView) => void;
  goBack: () => void;
} | null = null;

export function registerRouterBridge(bridge: typeof routerBridge) {
  routerBridge = bridge;
}

// Fast in-memory fallback cache for album/artist objects passed through native route params
const routeFallbackAlbums = new Map<string, import("../types/music").Album>();
const routeFallbackArtists = new Map<string, Artist>();
export function getRouteFallbackAlbum(id: string) {
  return routeFallbackAlbums.get(id);
}
export function getRouteFallbackArtist(id: string) {
  return routeFallbackArtists.get(id);
}

export const useAppStore = create<AppState>((set, get) => {
  onAuthChange((session) => get().applyAuthSession(session));

  const persist = () => savePersisted(get);
  const scheduleSync = () => {
    const st = get();
    if (!st.authUser || !st.cloudSync) return;
    if (syncDebounceTimer) clearTimeout(syncDebounceTimer);
    syncDebounceTimer = setTimeout(() => {
      syncDebounceTimer = null;
      void get().syncNow(true);
    }, 2200);
  };

  const rebuildMixes = () => {
    const s = get();
    if (!s.catalog) return;
    set({ mixes: buildMixes(s.catalog, s.liked, s.disliked, s.playLog, s.tasteArtists, s.tasteLiked) });
  };

  const refreshUpcomingWave = () => {
    const s = get();
    const cur = s.queue[s.queueIndex];
    if (!cur || !waveIds.has(cur.id)) return;
    void generateWave({
      mood: s.waveMood,
      discovery: s.waveDiscovery,
      taste: buildTaste(s.liked, s.recent, s.playLog, s.tasteArtists, s.disliked, s.tasteLiked),
      exclude: new Set([cur.id, ...s.recent.slice(0, 30).map((t) => t.id)]),
      fallback: s.catalog?.topTracks || [],
      size: 24,
    })
      .then((next) => {
        const now = get();
        if (!next.length || now.queue[now.queueIndex]?.id !== cur.id) return;
        next.forEach((t) => waveIds.add(t.id));
        set({ queue: [...now.queue.slice(0, now.queueIndex + 1), ...next] });
      })
      .catch(() => {});
  };

  const refillRadioIfNeeded = async () => {
    const { radio, autoplay, queue, queueIndex } = get();
    if (!radio || !autoplay || queue.length - queueIndex > 4) return;
    const seed = queue[queue.length - 1] || queue[queueIndex];
    if (!seed) return;
    if (waveIds.has(queue[queueIndex]?.id ?? "")) {
      try {
        const s = get();
        const more = await generateWave({
          mood: s.waveMood,
          discovery: s.waveDiscovery,
          taste: buildTaste(s.liked, s.recent, s.playLog, s.tasteArtists, s.disliked, s.tasteLiked),
          exclude: new Set([...s.queue.map((t) => t.id), ...s.recent.slice(0, 30).map((t) => t.id)]),
          fallback: s.catalog?.topTracks || [],
          size: 16,
        });
        if (more.length) {
          more.forEach((t) => waveIds.add(t.id));
          set({ queue: [...get().queue, ...more] });
        }
      } catch {
        // ignore
      }
      return;
    }
    try {
      const more = await fetchRadioTracks({ artistId: seed.artistId, artist: seed.artist });
      const s = get();
      const taste = buildTaste(s.liked, s.recent, s.playLog, s.tasteArtists, s.disliked, s.tasteLiked);
      const have = new Set(s.queue.map((t) => t.id));
      const fresh = more
        .filter((t) => !have.has(t.id) && !taste.dislikedIds.has(t.id) && !taste.dislikedArtists.has(artistKey(t.artist)))
        .slice(0, 14);
      if (fresh.length) set({ queue: [...get().queue, ...fresh] });
    } catch {
      // ignore
    }
  };

  const loadCurrent = async (autoplay = true) => {
    const { queue, queueIndex, effects, bestParts, cacheMode, cacheCapMb, liked, playLog } = get();
    const track = queue[queueIndex];
    if (!track) return;

    if (!effects.keepAcrossTracks && (effects.rate !== 1 || effects.semitones !== 0)) {
      const nextFx = { ...effects, rate: 1, semitones: 0 };
      set({ effects: nextFx });
      audioEngine.setRate(1, nextFx.linked, 0);
    }

    const token = ++loadToken;
    endedToken = -1;
    expectedDurationS = track.durationS || 0;

    set({
      loading: true,
      error: null,
      position: 0,
      duration: track.durationS || 0,
      peakWindow: null,
      lyrics: null,
      lyricsLoading: true,
      lyricsOffsetS: 0,
    });

    const lyricsPromise = loadTrackLyrics(track)
      .then((lyr) => {
        if (token === loadToken) set({ lyrics: lyr, lyricsLoading: false });
        return lyr;
      })
      .catch(() => {
        if (token === loadToken) set({ lyricsLoading: false });
        return null;
      });

    try {
      const offlineUri = getOfflineUri(track.id);
      let uri = offlineUri || "";
      let streamDur = track.durationS || 0;
      let userAgent: string | undefined;
      let videoId = track.videoId;

      if (!uri) {
        const resolved = await resolveTrackStream(track);
        if (token !== loadToken) return;
        uri = resolved.url;
        streamDur = resolved.durationS || streamDur;
        userAgent = resolved.userAgent;
        videoId = resolved.videoId || videoId;

        // Smart background auto-cache
        const isLiked = liked.some((t) => t.id === track.id);
        const playCount = playLog.reduce((n, e) => (e.trackId === track.id ? n + 1 : n), 0);
        const shouldCache = cacheMode === "all" || (cacheMode === "favorites" && (isLiked || playCount >= 2));
        if (shouldCache) {
          backgroundCacheTrack({ ...track, videoId }, uri, userAgent, cacheCapMb, () => {
            void get().refreshCacheList();
          });
        }
      }

      const enriched: Track = videoId ? { ...track, videoId } : track;
      expectedDurationS = streamDur || track.durationS || 0;
      let startAt = 0;
      let peak: PeakWindow | null = null;
      if (bestParts) {
        const lyr = await lyricsPromise;
        if (token !== loadToken) return;
        peak = await detectBestPart(enriched, streamDur || track.durationS, lyr);
        if (token !== loadToken) return;
        startAt = peak.start;
      }

      let dur: number;
      try {
        dur = await audioEngine.load(uri, {
          startAt,
          autoplay,
          track: enriched,
          headers: userAgent ? { "User-Agent": userAgent } : undefined,
        });
      } catch (firstErr) {
        if (token !== loadToken) return;
        // Self-heal once: evict stale cached stream URL (or fall back from bad offline file) and resolve fresh
        invalidateVideoStreamCache(videoId);
        const fresh = await resolveTrackStream(track);
        if (token !== loadToken) return;
        uri = fresh.url;
        streamDur = fresh.durationS || streamDur;
        userAgent = fresh.userAgent;
        videoId = fresh.videoId || videoId;
        dur = await audioEngine.load(uri, {
          startAt,
          autoplay,
          track: videoId ? { ...track, videoId } : enriched,
          headers: userAgent ? { "User-Agent": userAgent } : undefined,
        });
      }
      if (token !== loadToken) return;

      // Guard against iOS AVPlayer reporting 2x duration on fragmented YouTube AAC fMP4 streams
      const safeDur =
        expectedDurationS > 20 && dur > expectedDurationS * 1.35
          ? expectedDurationS
          : dur || expectedDurationS;
      const finalDur = safeDur || streamDur || track.durationS;
      if (finalDur > 0) expectedDurationS = finalDur;
      if (!peak && finalDur > 48) {
        void lyricsPromise.then((lyr) =>
          detectBestPart(enriched, finalDur, lyr).then((p) => {
            if (token === loadToken) set({ peakWindow: p });
          }),
        );
      }

      set({ loading: false, duration: finalDur, peakWindow: peak });
      void refillRadioIfNeeded();

      // Prefetch next track stream + native local audio file so Next/auto-advance is instant (~0ms)
      // and never stalls in iOS background when switching between songs.
      const capturedToken = token;
      setTimeout(() => {
        if (capturedToken !== loadToken) return;
        const st = get();
        const nextIdx = st.queueIndex + 1;
        const nextItem = st.queue[nextIdx];
        if (!nextItem) return;
        const nextOffline = getOfflineUri(nextItem.id);
        if (nextOffline) return;
        void resolveTrackStream(nextItem)
          .then((res) => {
            if (capturedToken !== loadToken) return;
            audioEngine.prefetch(res.url, res.userAgent ? { "User-Agent": res.userAgent } : undefined);
          })
          .catch(() => {});
      }, 1500);
    } catch (err) {
      if (token !== loadToken) return;
      const msg = err instanceof Error ? err.message : String(err);
      set({ loading: false, playing: false, error: msg });
      get().showToast(`Playback error: ${msg.slice(0, 60)}`);
    }
  };

  const advance = async (fromEnd: boolean) => {
    const { queue, queueIndex, repeat } = get();
    if (fromEnd && repeat === "one") {
      endedToken = -1;
      audioEngine.seek(0);
      audioEngine.play();
      return;
    }
    if (queueIndex + 1 < queue.length) {
      set({ queueIndex: queueIndex + 1 });
      await loadCurrent(true);
    } else if (repeat === "all" && queue.length) {
      set({ queueIndex: 0 });
      await loadCurrent(true);
    } else {
      await refillRadioIfNeeded();
      if (get().queueIndex + 1 < get().queue.length) {
        set({ queueIndex: get().queueIndex + 1 });
        await loadCurrent(true);
      } else {
        set({ playing: false });
      }
    }
  };

  audioEngine.bind({
    onState: (snap) => {
      const s = get();
      let dur = snap.duration > 0 ? snap.duration : s.duration;
      // Prevent iOS AVPlayer fMP4 2x duration bug (e.g. 2:46 Snowman reported as 5:31)
      if (expectedDurationS > 20 && dur > expectedDurationS * 1.35) {
        dur = expectedDurationS;
      }
      const nextPos = Math.min(snap.position, dur || snap.position);
      const posMoved = Math.abs(nextPos - s.position) >= 0.2;
      const durChanged = Math.abs(dur - s.duration) >= 0.5;
      if (posMoved || durChanged || snap.playing !== s.playing) {
        set({
          position: nextPos,
          duration: dur,
          playing: snap.playing,
        });
      }

      const cur = s.queue[s.queueIndex];
      if (cur && !s.loading) {
        const key = `${s.queueIndex}:${cur.id}`;
        if (listenTrackKey !== key) {
          if (playLogDirty) {
            playLogDirty = false;
            scheduleSync();
          }
          listenTrackKey = key;
          activeListenSec = 0;
          lastListenTickMs = snap.playing ? Date.now() : 0;
          lastPlayLogSyncSec = 0;
          lastCloudPlaySyncSec = 0;
          loggedEntryAt = 0;
        }
        if (snap.playing) {
          const now = Date.now();
          if (lastListenTickMs > 0) {
            const dt = (now - lastListenTickMs) / 1000;
            if (dt > 0 && dt <= 2.5) activeListenSec += dt;
          }
          lastListenTickMs = now;

          const needed = Math.min(120, Math.max(15, (dur || cur.durationS || 60) * 0.5));
          const maxTrackMs = Math.max(30, dur || cur.durationS || 240) * 1000;
          const cappedPlayedMs = Math.min(Math.round(activeListenSec * 1000), maxTrackMs);
          if (loggedTrackKey !== key && activeListenSec >= needed) {
            loggedTrackKey = key;
            loggedEntryAt = now;
            lastPlayLogSyncSec = activeListenSec;
            lastCloudPlaySyncSec = activeListenSec;
            playLogDirty = false;
            const recentlyLogged = s.playLog.some((e) => e.trackId === cur.id && Math.abs(now - e.at) < 60_000);
            if (!recentlyLogged) {
              const entry: PlayLogEntry = {
                trackId: cur.id,
                title: cur.title,
                artist: cur.artist,
                artistId: cur.artistId,
                artwork: cur.artwork,
                durationS: dur || cur.durationS || 180,
                playedMs: cappedPlayedMs,
                at: loggedEntryAt,
              };
              const nextRecent = [cur, ...s.recent.filter((t) => t.id !== cur.id)].slice(0, 60);
              set({ recent: nextRecent, playLog: [entry, ...s.playLog].slice(0, 1000) });
              persist();
              scheduleSync();
            }
          } else if (loggedTrackKey === key && loggedEntryAt > 0 && activeListenSec - lastPlayLogSyncSec >= 5) {
            lastPlayLogSyncSec = activeListenSec;
            set({
              playLog: s.playLog.map((e) =>
                e.at === loggedEntryAt && e.trackId === cur.id
                  ? { ...e, playedMs: cappedPlayedMs }
                  : e,
              ),
            });
            persist();
            playLogDirty = true;
            if (activeListenSec - lastCloudPlaySyncSec >= 30) {
              lastCloudPlaySyncSec = activeListenSec;
              playLogDirty = false;
              scheduleSync();
            }
          }
        } else {
          lastListenTickMs = 0;
          if (playLogDirty) {
            playLogDirty = false;
            scheduleSync();
          }
        }
      } else {
        lastListenTickMs = 0;
      }

      // Best Parts auto-advance
      if (
        s.bestParts &&
        s.peakWindow &&
        snap.playing &&
        !s.loading &&
        snap.position >= s.peakWindow.end - 0.3 &&
        endedToken !== loadToken
      ) {
        endedToken = loadToken;
        void advance(true);
      }
    },
    onEnded: () => {
      if (endedToken === loadToken) return;
      endedToken = loadToken;
      void advance(true);
    },
    onError: (msg) => set({ error: msg, loading: false }),
    onRemoteCommand: (ev) => {
      if (ev.command === "play") audioEngine.play();
      else if (ev.command === "pause") audioEngine.pause();
      else if (ev.command === "toggle") get().togglePlay();
      else if (ev.command === "next") void get().nextTrack();
      else if (ev.command === "prev" || ev.command === "previous") void get().prevTrack();
      else if (ev.command === "seek" && typeof ev.position === "number") get().seekTo(ev.position);
    },
  });

  warmStreamClient();

  audioEngine.setRate(initialEffects.rate, initialEffects.linked, initialEffects.semitones);
  audioEngine.setReverb(initialEffects.reverb, initialEffects.reverbRoom ?? 3.2, initialEffects.reverbDecay ?? 2.4);
  audioEngine.setEqualizer(initialEffects.eqOn, initialEffects.eq);

  return {
    activeTab: "home",
    stack: [{ name: "home" }],
    route: { name: "home" },
    switchTab: (tab) => {
      hapticLight();
      const next: RouteView = { name: tab };
      set({ activeTab: tab, stack: [next], route: next });
      routerBridge?.switchTab(tab);
    },
    navigate: (next) => {
      if (next.name === "album" && next.album) routeFallbackAlbums.set(next.id, next.album);
      if (next.name === "artist" && next.artist) routeFallbackArtists.set(next.id, next.artist);
      const tab: TabKey =
        next.name === "home" || next.name === "search" || next.name === "library" || next.name === "profile"
          ? next.name
          : get().activeTab;
      if (next.name === "home" || next.name === "search" || next.name === "library" || next.name === "profile") {
        set({ activeTab: tab, stack: [next], route: next });
      } else {
        set({ stack: [...get().stack, next], route: next });
      }
      routerBridge?.navigate(next);
    },
    goBack: () => {
      if (routerBridge) {
        routerBridge.goBack();
        return;
      }
      const stack = get().stack;
      if (stack.length <= 1) return;
      const nextStack = stack.slice(0, -1);
      set({ stack: nextStack, route: nextStack[nextStack.length - 1]! });
    },

    fullscreen: false,
    setFullscreen: (fullscreen) => set({ fullscreen }),
    fxSheetOpen: false,
    setFxSheetOpen: (fxSheetOpen) => set({ fxSheetOpen }),
    waveModalOpen: false,
    setWaveModalOpen: (waveModalOpen) => set({ waveModalOpen }),
    createPlaylistModalOpen: false,
    setCreatePlaylistModalOpen: (createPlaylistModalOpen) => set({ createPlaylistModalOpen }),
    authModalOpen: false,
    setAuthModalOpen: (authModalOpen) => set({ authModalOpen }),
    actionSheet: { open: false, items: [] },
    openActionSheet: (opts) => set({ actionSheet: { open: true, ...opts } }),
    closeActionSheet: () => set({ actionSheet: { open: false, items: [] } }),
    searchQuery: "",
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    searchHistory: persisted.searchHistory || [],
    addSearchHistory: (q) => {
      const clean = q.trim();
      if (clean.length < 2) return;
      set({
        searchHistory: [clean, ...get().searchHistory.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(
          0,
          15,
        ),
      });
      persist();
    },
    toast: null,
    showToast: (msg, ms = 2200) => {
      if (toastTimer) clearTimeout(toastTimer);
      set({ toast: msg });
      toastTimer = setTimeout(() => set({ toast: null }), ms);
    },

    catalog: null,
    mixes: [],
    catalogLoading: false,
    catalogError: null,
    loadCatalog: async (force = false) => {
      if (get().catalogLoading && !force) return;
      const token = ++catalogToken;
      set({ catalogLoading: true, catalogError: null });
      try {
        const s0 = get();
        const listened = buildTaste(s0.liked, s0.recent, s0.playLog, s0.tasteArtists, s0.disliked, s0.tasteLiked)
          .artists.slice(0, 8)
          .map((a) => a.name);
        const artists = [...new Set([...listened, ...s0.tasteArtists])];
        const cat = await fetchHomeCatalog({ genres: s0.tasteGenres, artists });
        if (token !== catalogToken) return;
        const s1 = get();
        set({
          catalog: cat,
          mixes: buildMixes(cat, s1.liked, s1.disliked, s1.playLog, s1.tasteArtists, s1.tasteLiked),
          catalogLoading: false,
        });
      } catch (err) {
        if (token !== catalogToken) return;
        set({ catalogLoading: false, catalogError: err instanceof Error ? err.message : "Failed to load catalog" });
      }
    },

    onboardingDone: persisted.onboardingDone ?? true,
    onboardingOpen: false,
    tasteGenres: persisted.tasteGenres || [],
    tasteArtists: persisted.tasteArtists || [],
    setOnboardingOpen: (onboardingOpen) => set({ onboardingOpen }),
    saveTastePreferences: (genres, artists) => {
      set({
        tasteGenres: genres,
        tasteArtists: artists,
        onboardingDone: true,
        onboardingOpen: false,
        profileUpdatedAt: Date.now(),
      });
      persist();
      scheduleSync();
      get().showToast(artists.length || genres.length ? "Home is now tuned to your taste" : "Using global charts");
      void get().loadCatalog(true);
    },
    skipOnboarding: () => {
      set({ onboardingDone: true, onboardingOpen: false });
      persist();
    },

    downloadedTracks: [],
    downloadsBytes: 0,
    downloadingIds: [],
    refreshDownloadsList: async () => {
      try {
        const { items, totalBytes } = await listDownloadedTracks();
        set({ downloadedTracks: items, downloadsBytes: totalBytes });
      } catch {
        // ignore
      }
    },
    downloadTrack: async (track) => {
      const s = get();
      if (s.downloadedTracks.some((d) => d.id === track.id)) {
        s.showToast("Already in Downloads");
        return;
      }
      if (s.downloadingIds.includes(track.id)) return;
      set({ downloadingIds: [...s.downloadingIds, track.id] });
      try {
        const res = await downloadTrackOffline(track);
        if (res.ok) {
          await get().refreshDownloadsList();
          get().showToast(`Downloaded “${track.title}”`);
        } else {
          get().showToast(`Download failed: ${(res.error || "error").slice(0, 60)}`);
        }
      } finally {
        set({ downloadingIds: get().downloadingIds.filter((id) => id !== track.id) });
      }
    },
    downloadPlaylist: async (tracks) => {
      const todo = dedupeTracks(tracks).filter((t) => !get().downloadedTracks.some((d) => d.id === t.id));
      if (!todo.length) {
        get().showToast("Already in Downloads");
        return;
      }
      let done = 0;
      for (const [i, t] of todo.entries()) {
        get().showToast(`Downloading ${i + 1}/${todo.length}: ${t.title}`, 20_000);
        set({ downloadingIds: [...get().downloadingIds, t.id] });
        try {
          const res = await downloadTrackOffline(t);
          if (res.ok) {
            done++;
            await get().refreshDownloadsList();
          }
        } finally {
          set({ downloadingIds: get().downloadingIds.filter((id) => id !== t.id) });
        }
      }
      get().showToast(`Downloaded ${done} song${done === 1 ? "" : "s"}`);
    },
    removeDownload: async (trackIdOrKey) => {
      const entry = get().downloadedTracks.find((d) => d.id === trackIdOrKey || d.downloadKey === trackIdOrKey);
      if (!entry) return;
      await deleteDownloadedTrack(entry.downloadKey);
      await get().refreshDownloadsList();
      get().showToast("Removed from Downloads");
    },
    clearDownloads: async () => {
      await clearDownloadedTracks();
      await get().refreshDownloadsList();
      get().showToast("Downloads cleared");
    },

    cachedTracks: [],
    cacheBytes: 0,
    refreshCacheList: async () => {
      try {
        const { items, totalBytes } = await listCachedTracks();
        set({ cachedTracks: items, cacheBytes: totalBytes });
      } catch {
        // ignore
      }
    },
    deleteCached: async (cacheKey) => {
      await deleteCachedTrack(cacheKey);
      await get().refreshCacheList();
    },
    clearCache: async () => {
      await clearAudioCache();
      await get().refreshCacheList();
      get().showToast("Audio cache cleared");
    },

    pinnedTrack: persisted.pinnedTrack ?? null,
    pinnedArtists: persisted.pinnedArtists || [],
    profileSections: { ...DEFAULT_PROFILE_SECTIONS, ...(persisted.profileSections || {}) },
    setPinnedTrack: (pinnedTrack) => {
      set({ pinnedTrack, profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
    },
    setPinnedArtists: (pinnedArtists) => {
      set({ pinnedArtists: pinnedArtists.slice(0, 6), profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
    },
    toggleProfileSection: (key) => {
      const cur = get().profileSections;
      set({ profileSections: { ...cur, [key]: !cur[key] }, profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
    },

    queue: [],
    queueIndex: 0,
    playing: false,
    loading: false,
    position: 0,
    duration: 0,
    error: null,
    shuffle: false,
    repeat: "off",
    radio: true,
    autoplay: persisted.autoplay ?? true,
    bestParts: persisted.bestParts ?? false,
    peakWindow: null,
    lyrics: null,
    lyricsLoading: false,
    lyricsOffsetS: 0,
    effects: initialEffects,
    customEq: initialCustomEq,
    nativeDspAvailable: isNativeDspAvailable(),
    saveCustomEq: (eq) => {
      set({ customEq: eq.slice(0, 10) });
      persist();
      get().showToast("Saved custom EQ preset");
    },

    playTracks: async (tracks, startIdx = 0, opts = {}) => {
      if (!tracks.length) return;
      hapticLight();
      let list = [...tracks];
      let idx = Math.max(0, Math.min(startIdx, list.length - 1));
      if (get().shuffle) {
        const first = list[idx]!;
        const rest = list.filter((_, i) => i !== idx).sort(() => Math.random() - 0.5);
        list = [first, ...rest];
        idx = 0;
      }
      set({ queue: list, queueIndex: idx, radio: opts.radio ?? get().autoplay });
      await loadCurrent(true);
    },
    playTrack: async (track) => {
      await get().playTracks([track], 0, { radio: true });
    },
    togglePlay: () => {
      hapticLight();
      const { queue, duration, loading } = get();
      if (loading) return;
      if (!queue.length) {
        void get().startWave();
        return;
      }
      if (duration === 0 && !get().playing) {
        void loadCurrent(true);
        return;
      }
      audioEngine.toggle();
    },
    nextTrack: async () => {
      hapticLight();
      await advance(false);
    },
    prevTrack: async () => {
      hapticLight();
      if (get().position > 3 || get().queueIndex === 0) {
        get().seekTo(0);
        return;
      }
      set({ queueIndex: get().queueIndex - 1 });
      await loadCurrent(true);
    },
    seekTo: (sec) => {
      const dur = get().duration;
      const target = dur > 0 ? Math.max(0, Math.min(sec, dur - 0.4)) : Math.max(0, sec);
      set({ position: target });
      audioEngine.seek(target);
    },
    jumpToQueue: async (idx) => {
      if (idx < 0 || idx >= get().queue.length) return;
      set({ queueIndex: idx });
      await loadCurrent(true);
    },
    addToQueue: (track) => {
      set({ queue: [...get().queue, track] });
      get().showToast(`Added “${track.title}” to queue`);
    },
    playNext: (track) => {
      const q = [...get().queue];
      q.splice(get().queueIndex + 1, 0, track);
      set({ queue: q });
      get().showToast(`Playing “${track.title}” next`);
    },
    removeFromQueue: (idx) => {
      const { queue, queueIndex } = get();
      if (idx === queueIndex) return;
      set({
        queue: queue.filter((_, i) => i !== idx),
        queueIndex: idx < queueIndex ? queueIndex - 1 : queueIndex,
      });
    },
    clearUpcoming: () => {
      const { queue, queueIndex } = get();
      set({ queue: queue.slice(0, queueIndex + 1) });
    },
    setShuffle: (shuffle) => {
      hapticLight();
      set({ shuffle });
    },
    cycleRepeat: () => {
      hapticLight();
      const r = get().repeat;
      set({ repeat: r === "off" ? "all" : r === "all" ? "one" : "off" });
    },
    setEffects: (patch) => {
      const next = { ...get().effects, ...patch };
      set({ effects: next });
      audioEngine.setRate(next.rate, next.linked, next.semitones);
      audioEngine.setReverb(next.reverb, next.reverbRoom ?? 3.2, next.reverbDecay ?? 2.4);
      audioEngine.setEqualizer(next.eqOn, next.eq);
      persist();
    },
    resetEffects: () => {
      const prev = get().effects;
      const next: EffectsState = {
        ...DEFAULT_EFFECTS,
        keepAcrossTracks: prev.keepAcrossTracks,
      };
      set({ effects: next });
      audioEngine.setRate(next.rate, next.linked, next.semitones);
      audioEngine.setReverb(next.reverb, next.reverbRoom, next.reverbDecay);
      audioEngine.setEqualizer(next.eqOn, next.eq);
      persist();
      get().showToast("Playback FX & EQ reset");
    },
    setBestParts: (bestParts) => {
      set({ bestParts });
      persist();
      const cur = get().queue[get().queueIndex];
      if (bestParts && cur) {
        void detectBestPart(cur, get().duration || cur.durationS, get().lyrics).then((p) => {
          set({ peakWindow: p });
          if (get().playing) get().seekTo(p.start);
        });
      }
    },
    setLyricsOffsetS: (lyricsOffsetS) => set({ lyricsOffsetS }),

    waveMood: persisted.waveMood || "for-you",
    waveDiscovery: persisted.waveDiscovery || "balanced",
    waveBusy: false,
    setWaveDiscovery: (waveDiscovery) => {
      set({ waveDiscovery, profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
    },
    startWave: async (moodId) => {
      const mood = moodId || get().waveMood;
      set({ waveMood: mood, waveBusy: true });
      persist();
      try {
        const s = get();
        const tracks = await generateWave({
          mood,
          discovery: s.waveDiscovery,
          taste: buildTaste(s.liked, s.recent, s.playLog, s.tasteArtists, s.disliked, s.tasteLiked),
          exclude: new Set(s.recent.slice(0, 20).map((t) => t.id)),
          fallback: s.catalog?.topTracks || [],
          size: 30,
        });
        if (tracks.length) {
          waveIds.clear();
          tracks.forEach((t) => waveIds.add(t.id));
          await get().playTracks(tracks, 0, { radio: true });
        }
      } finally {
        set({ waveBusy: false });
      }
    },

    liked: persisted.liked || [],
    tasteLiked: persisted.tasteLiked || [],
    disliked: persisted.disliked || [],
    recent: persisted.recent || [],
    playlists: persisted.playlists || [],
    playLog: sanitizePlayLog(persisted.playLog || []),

    toggleLike: (track) => {
      hapticLight();
      const has = get().liked.some((t) => t.id === track.id);
      const liked = has ? get().liked.filter((t) => t.id !== track.id) : [track, ...get().liked];
      const nextDel = { ...get().deletedLikes };
      if (has) nextDel[track.id] = Date.now();
      else delete nextDel[track.id];
      set({ liked, deletedLikes: nextDel });
      persist();
      rebuildMixes();
      scheduleSync();
      get().showToast(has ? "Removed from Liked Songs" : "Saved to Liked Songs");
    },
    toggleTasteLike: (track) => {
      hapticLight();
      const s = get();
      const has = s.tasteLiked.some((t) => t.id === track.id);
      if (has) {
        set({
          tasteLiked: s.tasteLiked.filter((t) => t.id !== track.id),
          profileUpdatedAt: Date.now(),
        });
        persist();
        rebuildMixes();
        scheduleSync();
        get().showToast("Removed from taste preferences");
        return;
      }
      const nextTasteLiked = [track, ...s.tasteLiked.filter((t) => t.id !== track.id)].slice(0, 300);
      const nextDisliked = s.disliked.filter((t) => t.id !== track.id);
      set({
        tasteLiked: nextTasteLiked,
        disliked: nextDisliked,
        profileUpdatedAt: Date.now(),
      });
      persist();
      rebuildMixes();
      refreshUpcomingWave();
      scheduleSync();
      get().showToast(`Noted · More like ${track.artist} in Wave & Mixes`);
    },
    toggleDislike: (track) => {
      hapticLight();
      const s = get();
      const has = s.disliked.some((t) => t.id === track.id);
      if (has) {
        set({
          disliked: s.disliked.filter((t) => t.id !== track.id),
          profileUpdatedAt: Date.now(),
        });
        persist();
        rebuildMixes();
        scheduleSync();
        get().showToast("Removed dislike");
        return;
      }

      const nextTasteLiked = s.tasteLiked.filter((t) => t.id !== track.id);
      const nextDisliked = [track, ...s.disliked.filter((t) => t.id !== track.id)].slice(0, 300);

      const cur = s.queue[s.queueIndex];
      const badArtist = artistKey(track.artist);
      const head = s.queue.slice(0, s.queueIndex + 1);
      const tail = s.queue.slice(s.queueIndex + 1).filter((t) => {
        if (t.id === track.id) return false;
        if (waveIds.has(t.id) && artistKey(t.artist) === badArtist) return false;
        return true;
      });

      set({
        tasteLiked: nextTasteLiked,
        disliked: nextDisliked,
        queue: [...head, ...tail],
        profileUpdatedAt: Date.now(),
      });
      persist();
      rebuildMixes();
      scheduleSync();
      get().showToast(`Noted · Less like ${track.artist} in Wave & Mixes`);

      if (cur?.id === track.id) {
        void get().nextTrack();
      } else {
        refreshUpcomingWave();
      }
    },
    createPlaylist: (opts) => {
      const idx = get().playlists.length + 1;
      const cfg = typeof opts === "string" ? { name: opts } : opts || {};
      const pl: Playlist = {
        id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: cfg.name?.trim() || `My Playlist #${idx}`,
        description: cfg.description?.trim() || "",
        cover: cfg.cover || undefined,
        tracks: [],
        pinned: cfg.pinned ?? true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      set({ playlists: [pl, ...get().playlists] });
      persist();
      scheduleSync();
      get().showToast(`Created “${pl.name}”`);
      return pl;
    },
    renamePlaylist: (id, name, description, cover) => {
      set({
        playlists: get().playlists.map((p) =>
          p.id === id
            ? {
                ...p,
                name: name.trim() || p.name,
                description: description !== undefined ? description.trim() : p.description,
                cover: cover === undefined ? p.cover : cover || undefined,
                updatedAt: Date.now(),
              }
            : p,
        ),
      });
      persist();
      scheduleSync();
      get().showToast("Playlist updated");
    },
    deletePlaylist: (id) => {
      const nextDel = { ...get().deletedPlaylists, [playlistCloudId(id)]: Date.now() };
      set({ playlists: get().playlists.filter((p) => p.id !== id), deletedPlaylists: nextDel });
      persist();
      scheduleSync();
      const cur = get().route;
      if (cur.name === "playlist" && cur.id === id) get().switchTab("library");
      get().showToast("Playlist deleted");
    },
    togglePinPlaylist: (id) => {
      set({
        playlists: get().playlists.map((p) => (p.id === id ? { ...p, pinned: !p.pinned, updatedAt: Date.now() } : p)),
      });
      persist();
      scheduleSync();
    },
    sharePlaylist: async (id) => {
      const s = get();
      const pl = s.playlists.find((p) => p.id === id);
      if (!pl) return { ok: false, error: "Playlist not found" };
      if (!s.authUser) {
        s.setAuthModalOpen(true);
        s.showToast("Sign in to share playlists via novcept.com");
        return { ok: false, error: "Sign in required" };
      }
      const now = Date.now();
      const updated: Playlist = { ...pl, isPublic: true, updatedAt: now };
      const res = await publishPlaylistForShare(s.authUser.id, updated, true);
      if (!res.ok || !res.shareUrl) {
        s.showToast(res.error || "Could not create share link");
        return { ok: false, error: res.error };
      }
      set({
        playlists: get().playlists.map((p) =>
          p.id === id
            ? { ...p, isPublic: true, ...(res.coverUrl ? { cover: res.coverUrl } : {}), updatedAt: now }
            : p,
        ),
      });
      persist();
      return { ok: true, url: res.shareUrl };
    },
    setPlaylistPublic: async (id, isPublic) => {
      const s = get();
      const pl = s.playlists.find((p) => p.id === id);
      if (!pl) return;
      const now = Date.now();
      const updated: Playlist = { ...pl, isPublic, updatedAt: now };
      set({ playlists: s.playlists.map((p) => (p.id === id ? updated : p)) });
      persist();
      if (s.authUser) await publishPlaylistForShare(s.authUser.id, updated, isPublic);
      s.showToast(isPublic ? "Playlist is now public" : "Playlist set to private");
    },
    saveSharedPlaylist: (shared) => {
      const now = Date.now();
      const pl: Playlist = {
        id: `pl-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: shared.name,
        description: shared.description || (shared.ownerHandle ? `Shared by ${shared.ownerHandle}` : ""),
        cover: shared.cover,
        tracks: [...shared.tracks],
        pinned: true,
        isPublic: false,
        createdAt: now,
        updatedAt: now,
      };
      set({ playlists: [pl, ...get().playlists] });
      persist();
      scheduleSync();
      get().navigate({ name: "playlist", id: pl.id });
      get().showToast(`Saved “${pl.name}” to your Library`);
      return pl;
    },
    importPlaylistFromUrl: async (rawUrl) => {
      const url = rawUrl.trim();
      if (!url) return { ok: false, error: "Paste a Spotify, YouTube, or novcept.com playlist link" };
      try {
        const res = await fetch("https://novcept.com/api/import-playlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          source?: string;
          name?: string;
          description?: string;
          cover?: string;
          tracks?: Track[];
        };
        if (!res.ok || !data.ok || !Array.isArray(data.tracks) || data.tracks.length === 0) {
          const msg = data.error || "Could not import playlist";
          get().showToast(msg);
          return { ok: false, error: msg };
        }
        const now = Date.now();
        const pl: Playlist = {
          id: `pl-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          name: (data.name || "Imported Playlist").slice(0, 120),
          description: data.description || "",
          cover: data.cover || data.tracks[0]?.artwork || undefined,
          tracks: data.tracks,
          pinned: true,
          isPublic: false,
          createdAt: now,
          updatedAt: now,
        };
        set({ playlists: [pl, ...get().playlists] });
        persist();
        scheduleSync();
        get().navigate({ name: "playlist", id: pl.id });
        get().showToast(`Imported “${pl.name}” (${pl.tracks.length} songs)`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error importing playlist";
        get().showToast(msg);
        return { ok: false, error: msg };
      }
    },
    addTrackToPlaylist: (playlistId, track) => {
      const pl = get().playlists.find((p) => p.id === playlistId);
      if (!pl || pl.tracks.some((t) => t.id === track.id)) return false;
      set({
        playlists: get().playlists.map((p) =>
          p.id === playlistId ? { ...p, tracks: [...p.tracks, track], updatedAt: Date.now() } : p,
        ),
      });
      persist();
      scheduleSync();
      return true;
    },
    removeTrackFromPlaylist: (playlistId, index) => {
      set({
        playlists: get().playlists.map((p) =>
          p.id === playlistId ? { ...p, tracks: p.tracks.filter((_, i) => i !== index), updatedAt: Date.now() } : p,
        ),
      });
      persist();
      scheduleSync();
    },

    displayName: persisted.displayName || "",
    handle: persisted.handle || "",
    profileAvatar: persisted.profileAvatar || null,
    updateProfileAvatar: (profileAvatar) => {
      set({ profileAvatar, profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
      get().showToast(profileAvatar ? "Profile photo updated" : "Profile photo removed");
    },
    profileBanner: persisted.profileBanner || null,
    updateProfileBanner: (profileBanner) => {
      set({ profileBanner, profileUpdatedAt: Date.now() });
      persist();
      scheduleSync();
      get().showToast(profileBanner ? "Banner updated" : "Banner removed");
    },
    profileBio: persisted.profileBio ?? "",
    lyricsSize: persisted.lyricsSize || "medium",
    themeSurface: persisted.themeSurface || "obsidian",
    ambientGlow: persisted.ambientGlow ?? 60,
    rowDensity: persisted.rowDensity || "comfortable",
    audioQuality: persisted.audioQuality || "high",
    cloudSync: persisted.cloudSync ?? true,
    cacheCapMb: persisted.cacheCapMb ?? 500,
    cacheMode: persisted.cacheMode ?? "favorites",

    updateSettings: (patch) => {
      const touchesProfile =
        patch.displayName !== undefined ||
        patch.handle !== undefined ||
        patch.profileBio !== undefined ||
        patch.themeSurface !== undefined ||
        patch.ambientGlow !== undefined;
      set(touchesProfile ? { ...patch, profileUpdatedAt: Date.now() } : patch);
      persist();
      if (touchesProfile || patch.cloudSync === true) scheduleSync();
    },
    clearHistory: () => {
      const uid = get().authUser?.id;
      const clearedAt = Date.now();
      playLogDirty = false;
      loggedTrackKey = "";
      loggedEntryAt = 0;
      set({ recent: [], playLog: [], searchHistory: [], historyClearedAt: clearedAt });
      persist();
      if (uid) void clearCloudPlays(uid, clearedAt);
      get().showToast(uid ? "Listening history cleared across your account" : "Listening history cleared");
    },

    authUser: null,
    connectedProviders: [],
    applyAuthSession: (session) => {
      const prevId = get().authUser?.id ?? null;
      const lastUid = get().lastSignedInUid;
      const user = session?.user ?? null;
      const authUser = userFromSupabase(user);
      const switchedAccount = Boolean(authUser && lastUid && authUser.id !== lastUid);
      set({
        authUser,
        connectedProviders: providersFromSupabase(user),
        ...(authUser ? { lastSignedInUid: authUser.id } : {}),
        ...(switchedAccount ? { playLog: [], recent: [], historyClearedAt: 0 } : {}),
      });
      if (switchedAccount) persist();
      if (authUser?.avatarUrl && !get().profileAvatar) {
        set({ profileAvatar: authUser.avatarUrl });
        persist();
      }
      if (authUser?.email) {
        rememberHandleEmail(get().handle || authUser.name, authUser.email);
      }
      if (authUser && authUser.id !== prevId && get().cloudSync) {
        setTimeout(() => void get().syncNow(true), 200);
      }
    },
    refreshAuthSession: async () => {
      const session = await getSession();
      get().applyAuthSession(session);
    },
    signOutAccount: async () => {
      await supabaseSignOut();
      set({ authUser: null, connectedProviders: [], syncStatus: "idle", syncError: null });
      get().showToast("Signed out");
    },

    syncStatus: "idle",
    lastSyncedAt: null,
    syncError: null,
    deletedLikes: persisted.deletedLikes || {},
    deletedPlaylists: persisted.deletedPlaylists || {},
    profileUpdatedAt: persisted.profileUpdatedAt || 0,
    historyClearedAt: persisted.historyClearedAt || 0,
    lastSignedInUid: persisted.lastSignedInUid ?? null,
    syncNow: async (silent = false) => {
      const s = get();
      if (!s.authUser) return;
      set({ syncStatus: "syncing", syncError: null });
      const res = await runCloudSync(s.authUser.id, {
        liked: s.liked,
        tasteLiked: s.tasteLiked,
        disliked: s.disliked,
        recent: s.recent,
        playlists: s.playlists,
        playLog: s.playLog,
        displayName: s.displayName,
        handle: s.handle,
        profileAvatar: s.profileAvatar,
        profileBanner: s.profileBanner,
        profileBio: s.profileBio,
        pinnedTrack: s.pinnedTrack,
        pinnedArtists: s.pinnedArtists,
        profileSections: s.profileSections,
        tasteGenres: s.tasteGenres,
        tasteArtists: s.tasteArtists,
        themeSurface: s.themeSurface,
        ambientGlow: s.ambientGlow,
        waveDiscovery: s.waveDiscovery,
        deletedLikes: s.deletedLikes,
        deletedPlaylists: s.deletedPlaylists,
        profileUpdatedAt: s.profileUpdatedAt,
        historyClearedAt: s.historyClearedAt,
      });
      if (!res.ok) {
        set({ syncStatus: "error", syncError: res.error || "Sync failed" });
        if (!silent) get().showToast(`Sync failed: ${(res.error || "error").slice(0, 60)}`);
        return;
      }
      const p = res.patch || {};
      const nextDelLikes = { ...get().deletedLikes };
      for (const id of p.clearDeletedLikes || []) delete nextDelLikes[id];
      const nextDelPls = { ...get().deletedPlaylists };
      for (const id of p.clearDeletedPlaylists || []) delete nextDelPls[id];

      const tasteChanged = Boolean(p.tasteArtists?.length || p.tasteGenres?.length);
      set({
        ...(p.liked ? { liked: p.liked } : {}),
        ...(p.tasteLiked ? { tasteLiked: p.tasteLiked } : {}),
        ...(p.disliked ? { disliked: p.disliked } : {}),
        ...(p.recent !== undefined ? { recent: p.recent } : {}),
        ...(p.playlists ? { playlists: p.playlists } : {}),
        ...(p.playLog !== undefined ? { playLog: p.playLog } : {}),
        ...(p.historyClearedAt !== undefined ? { historyClearedAt: p.historyClearedAt } : {}),
        ...(p.displayName !== undefined ? { displayName: p.displayName } : {}),
        ...(p.handle !== undefined ? { handle: p.handle } : {}),
        ...(p.profileAvatar !== undefined ? { profileAvatar: p.profileAvatar } : {}),
        ...(p.profileBanner !== undefined ? { profileBanner: p.profileBanner } : {}),
        ...(p.profileBio !== undefined ? { profileBio: p.profileBio } : {}),
        ...(p.pinnedTrack !== undefined ? { pinnedTrack: p.pinnedTrack } : {}),
        ...(p.pinnedArtists ? { pinnedArtists: p.pinnedArtists } : {}),
        ...(p.profileSections ? { profileSections: p.profileSections } : {}),
        ...(p.tasteGenres ? { tasteGenres: p.tasteGenres } : {}),
        ...(p.tasteArtists ? { tasteArtists: p.tasteArtists } : {}),
        ...(p.themeSurface ? { themeSurface: p.themeSurface } : {}),
        ...(p.ambientGlow !== undefined ? { ambientGlow: p.ambientGlow } : {}),
        ...(p.waveDiscovery ? { waveDiscovery: p.waveDiscovery } : {}),
        deletedLikes: nextDelLikes,
        deletedPlaylists: nextDelPls,
        syncStatus: "synced",
        lastSyncedAt: Date.now(),
        syncError: null,
      });
      persist();
      if (p.liked || p.tasteLiked || p.disliked) rebuildMixes();
      if (tasteChanged) void get().loadCatalog(true);
      if (get().authUser?.email && (p.handle || get().handle)) {
        rememberHandleEmail(p.handle || get().handle, get().authUser?.email);
      }
      if (!silent) get().showToast("Synced with novcept.com cloud");
    },
  };
});
