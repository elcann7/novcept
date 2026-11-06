// the user's own library: liked songs, downloads (files on the phone) and history
import { create } from "zustand";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { Track } from "../services/types";
import { resolveStream } from "../services/stream";
import { readJson, writeJson } from "./storage";

export interface Download {
  track: Track;
  file: string;
  bytes: number;
  savedAt: number;
  /** exact length from youtube (the player's own guess can be minutes off) */
  durationS?: number;
}

interface LibraryState {
  liked: Track[];
  downloads: Record<string, Download>;
  downloading: Record<string, true>;
  recent: Track[];
  isLiked: (id: string) => boolean;
  toggleLike: (track: Track) => void;
  download: (track: Track) => Promise<boolean>;
  removeDownload: (id: string) => void;
  downloadAll: (tracks: Track[]) => Promise<void>;
  played: (track: Track) => void;
  /** real listens per artist (30 s+), the only thing mixes are built from */
  artistPlays: Record<string, ArtistPlays>;
  listened: (track: Track) => void;
  /** skips (next before 30 s) per artist: a "not for me" signal */
  skips: Record<string, number>;
  skipped: (track: Track) => void;
}

export interface ArtistPlays {
  count: number;
  /** their song played most recently: the radio seed of the mix */
  seed: Track;
  last: number;
}

const LIKED_KEY = "library.liked";
const DOWNLOADS_KEY = "library.downloads";
const RECENT_KEY = "library.recent";
const PLAYS_KEY = "library.artistPlays";
const SKIPS_KEY = "library.skips";

const downloadsDir = () => {
  const dir = new Directory(Paths.document, "downloads");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
};

export const useLibrary = create<LibraryState>((set, get) => ({
  liked: readJson<Track[]>(LIKED_KEY, []),
  downloads: readJson<Record<string, Download>>(DOWNLOADS_KEY, {}),
  downloading: {},
  recent: readJson<Track[]>(RECENT_KEY, []),
  artistPlays: readJson<Record<string, ArtistPlays>>(PLAYS_KEY, {}),
  skips: readJson<Record<string, number>>(SKIPS_KEY, {}),

  isLiked: (id) => get().liked.some((track) => track.id === id),

  toggleLike: (track) => {
    const liked = get().isLiked(track.id)
      ? get().liked.filter((item) => item.id !== track.id)
      : [track, ...get().liked];
    writeJson(LIKED_KEY, liked);
    set({ liked });
  },

  download: async (track) => {
    if (get().downloads[track.id] || get().downloading[track.id]) return true;
    if (Platform.OS === "web") return false;
    set({ downloading: { ...get().downloading, [track.id]: true } });
    try {
      const stream = await resolveStream(track.id);
      const target = new File(downloadsDir(), `${track.id}.m4a`);
      if (target.exists) target.delete();
      const file = await File.downloadFileAsync(stream.url, target, {
        headers: stream.contentLength
          ? { range: `bytes=0-${stream.contentLength - 1}` }
          : {},
      });
      const downloads = {
        ...get().downloads,
        [track.id]: { track, file: file.uri, bytes: file.size ?? 0, savedAt: Date.now(), durationS: stream.durationS },
      };
      writeJson(DOWNLOADS_KEY, downloads);
      set({ downloads });
      return true;
    } catch {
      return false;
    } finally {
      const downloading = { ...get().downloading };
      delete downloading[track.id];
      set({ downloading });
    }
  },

  removeDownload: (id) => {
    const entry = get().downloads[id];
    if (entry) {
      try {
        const file = new File(entry.file);
        if (file.exists) file.delete();
      } catch {
        // already gone
      }
    }
    const downloads = { ...get().downloads };
    delete downloads[id];
    writeJson(DOWNLOADS_KEY, downloads);
    set({ downloads });
  },

  downloadAll: async (tracks) => {
    for (const track of tracks) await get().download(track);
  },

  played: (track) => {
    const recent = [track, ...get().recent.filter((item) => item.id !== track.id)].slice(0, 60);
    writeJson(RECENT_KEY, recent);
    set({ recent });
  },

  listened: (track) => {
    const name = track.artists[0]?.name;
    if (!name) return;
    const plays = { ...get().artistPlays };
    plays[name] = { count: (plays[name]?.count ?? 0) + 1, seed: track, last: Date.now() };
    writeJson(PLAYS_KEY, plays);
    set({ artistPlays: plays });
  },

  skipped: (track) => {
    const name = track.artists[0]?.name;
    if (!name) return;
    const skips = { ...get().skips, [name]: (get().skips[name] ?? 0) + 1 };
    writeJson(SKIPS_KEY, skips);
    set({ skips });
  },
}));
