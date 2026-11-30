// the user's own library: liked songs, downloads (files on the phone) and history
import { create } from "zustand";
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import type { Track } from "../services/types";
import { resolveStream } from "../services/stream";
import { upNext } from "../services/youtube";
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
  /** skips (next before most of the song was heard) per artist */
  skips: Record<string, number>;
  skipped: (track: Track) => void;
  /** "bəyənmədim": songs the user never wants again */
  disliked: Record<string, { track: Track; at: number }>;
  artistDislikes: Record<string, number>;
  /** songs youtube plays next to disliked ones: their "type" */
  avoid: Record<string, number>;
  dislike: (track: Track) => void;
  undislike: (track: Track) => void;
  /** bumps on every taste signal (listen, skip, like, dislike) */
  tasteVersion: number;
}

export interface ArtistPlays {
  count: number;
  /** their song played most recently: the radio seed of the mix */
  seed: Track;
  last: number;
}

export const LIKED_KEY = "library.liked";
const DOWNLOADS_KEY = "library.downloads";
const RECENT_KEY = "library.recent";
const PLAYS_KEY = "library.artistPlays";
const SKIPS_KEY = "library.skips";
const DISLIKED_KEY = "library.disliked";
const ARTIST_DISLIKES_KEY = "library.artistDislikes";
const AVOID_KEY = "library.avoid";
/** how many neighbours of a disliked song are remembered */
const AVOID_PER_SONG = 12;
const AVOID_MAX = 600;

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
  disliked: readJson<Record<string, { track: Track; at: number }>>(DISLIKED_KEY, {}),
  artistDislikes: readJson<Record<string, number>>(ARTIST_DISLIKES_KEY, {}),
  avoid: readJson<Record<string, number>>(AVOID_KEY, {}),
  tasteVersion: 0,

  isLiked: (id) => get().liked.some((track) => track.id === id),

  toggleLike: (track) => {
    const liking = !get().isLiked(track.id);
    const liked = liking ? [track, ...get().liked] : get().liked.filter((item) => item.id !== track.id);
    writeJson(LIKED_KEY, liked);
    set({ liked, tasteVersion: get().tasteVersion + 1 });
    // liking a song takes back a dislike
    if (liking && get().disliked[track.id]) get().undislike(track);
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
    set({ artistPlays: plays, tasteVersion: get().tasteVersion + 1 });
  },

  skipped: (track) => {
    const name = track.artists[0]?.name;
    if (!name) return;
    const skips = { ...get().skips, [name]: (get().skips[name] ?? 0) + 1 };
    writeJson(SKIPS_KEY, skips);
    set({ skips, tasteVersion: get().tasteVersion + 1 });
  },

  dislike: (track) => {
    const name = track.artists[0]?.name;
    const disliked = { ...get().disliked, [track.id]: { track, at: Date.now() } };
    const artistDislikes = name ? { ...get().artistDislikes, [name]: (get().artistDislikes[name] ?? 0) + 1 } : get().artistDislikes;
    const liked = get().liked.filter((item) => item.id !== track.id);
    writeJson(DISLIKED_KEY, disliked);
    writeJson(ARTIST_DISLIKES_KEY, artistDislikes);
    writeJson(LIKED_KEY, liked);
    set({ disliked, artistDislikes, liked, tasteVersion: get().tasteVersion + 1 });
    // learn the type: what youtube would play around this song gets pushed down too
    void upNext(track.id)
      .then((radio) => {
        const avoid = { ...get().avoid };
        for (const near of radio.filter((item) => item.id !== track.id).slice(0, AVOID_PER_SONG))
          avoid[near.id] = (avoid[near.id] ?? 0) + 1;
        const trimmed = Object.fromEntries(
          Object.entries(avoid)
            .sort((a, b) => b[1] - a[1])
            .slice(0, AVOID_MAX),
        );
        writeJson(AVOID_KEY, trimmed);
        set({ avoid: trimmed, tasteVersion: get().tasteVersion + 1 });
      })
      .catch(() => {});
  },

  undislike: (track) => {
    const name = track.artists[0]?.name;
    const disliked = { ...get().disliked };
    delete disliked[track.id];
    const artistDislikes = { ...get().artistDislikes };
    if (name && artistDislikes[name]) artistDislikes[name] -= 1;
    writeJson(DISLIKED_KEY, disliked);
    writeJson(ARTIST_DISLIKES_KEY, artistDislikes);
    set({ disliked, artistDislikes, tasteVersion: get().tasteVersion + 1 });
  },
}));
