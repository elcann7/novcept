// the user's own playlists: made here or imported from another app
import { create } from "zustand";
import type { Track } from "../services/types";
import { readJson, writeJson } from "./storage";
import { tr } from "../i18n";

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
  /** where it was imported from, if anywhere */
  source?: "spotify" | "apple" | "youtube";
  /** shown on the profile */
  pinned?: boolean;
}

interface PlaylistsState {
  playlists: Playlist[];
  byId: (id: string) => Playlist | undefined;
  create: (name: string, tracks?: Track[], source?: Playlist["source"]) => Playlist;
  rename: (id: string, name: string) => void;
  setDescription: (id: string, description: string) => void;
  togglePin: (id: string) => void;
  remove: (id: string) => void;
  addTracks: (id: string, tracks: Track[]) => number;
  removeTrack: (id: string, index: number) => void;
  moveTrack: (id: string, from: number, to: number) => void;
}

export const PLAYLISTS_KEY = "playlists.v1";
const KEY = PLAYLISTS_KEY;

export const usePlaylists = create<PlaylistsState>((set, get) => {
  const save = (playlists: Playlist[]) => {
    writeJson(KEY, playlists);
    set({ playlists });
  };
  const update = (id: string, change: (playlist: Playlist) => Playlist) =>
    save(get().playlists.map((playlist) => (playlist.id === id ? { ...change(playlist), updatedAt: Date.now() } : playlist)));

  return {
    playlists: readJson<Playlist[]>(KEY, []),
    byId: (id) => get().playlists.find((playlist) => playlist.id === id),
    create: (name, tracks = [], source) => {
      const playlist: Playlist = {
        id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || tr("create.defaultName", { n: get().playlists.length + 1 }),
        tracks,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        ...(source ? { source } : {}),
      };
      save([playlist, ...get().playlists]);
      return playlist;
    },
    rename: (id, name) => update(id, (playlist) => ({ ...playlist, name: name.trim() || playlist.name })),
    setDescription: (id, description) => update(id, (playlist) => ({ ...playlist, description: description.trim() || undefined })),
    togglePin: (id) => update(id, (playlist) => ({ ...playlist, pinned: !playlist.pinned })),
    remove: (id) => save(get().playlists.filter((playlist) => playlist.id !== id)),
    addTracks: (id, tracks) => {
      let added = 0;
      update(id, (playlist) => {
        const have = new Set(playlist.tracks.map((track) => track.id));
        const fresh = tracks.filter((track) => !have.has(track.id));
        added = fresh.length;
        return { ...playlist, tracks: [...playlist.tracks, ...fresh] };
      });
      return added;
    },
    removeTrack: (id, index) =>
      update(id, (playlist) => ({ ...playlist, tracks: playlist.tracks.filter((_, i) => i !== index) })),
    moveTrack: (id, from, to) =>
      update(id, (playlist) => {
        if (to < 0 || to >= playlist.tracks.length) return playlist;
        const tracks = [...playlist.tracks];
        const [moved] = tracks.splice(from, 1);
        tracks.splice(to, 0, moved);
        return { ...playlist, tracks };
      }),
  };
});

export const playlistCovers = (playlist: Playlist) =>
  [...new Set(playlist.tracks.map((track) => track.artwork).filter(Boolean))].slice(0, 4);
