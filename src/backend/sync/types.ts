// types shared by the sync engine and its adapters. type-only imports: nothing here pulls in react native.
import type { Track } from "../../services/types";
import type { PlayRow } from "../../services/playSession";

export type { Track, PlayRow };

/** the local playlist shape (src/store/playlists.ts), repeated here so the core has no store imports */
export interface SyncPlaylist {
  id: string;
  name: string;
  description?: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
  source?: "spotify" | "apple" | "youtube";
  pinned?: boolean;
}

export interface LocalProfile {
  displayName: string;
  handle: string;
  /** a file on the phone, a remote url (picked on another device) or nothing */
  avatarUri: string | null;
}

export interface LocalPlayKey {
  /** local row id: grows with every play, never reused */
  id: number;
  trackId: string;
  startedAt: number;
}

/** everything the engine needs from the app's own storage. implemented over zustand + sqlite in local.ts */
export interface LocalAdapter {
  likes(): Track[];
  /** `add` goes to the front in the given order */
  applyLikes(change: { add: Track[]; remove: string[] }): void;
  playlists(): SyncPlaylist[];
  applyPlaylists(change: { upsert: SyncPlaylist[]; remove: string[] }): void;
  playKeys(): LocalPlayKey[];
  maxPlayId(): number;
  /** rows with afterId < id <= upToId, oldest first */
  playsPage(afterId: number, upToId: number, limit: number): (PlayRow & { id: number })[];
  addPlays(rows: PlayRow[]): void;
  profile(): LocalProfile;
  applyProfile(change: Partial<LocalProfile>): void;
}

/** small synchronous key-value storage (the app's kv store; a Map in tests) */
export interface KV {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export type OpBody =
  | { kind: "like"; at: number; track: Track }
  | { kind: "unlike"; at: number; track: Track }
  | { kind: "playlist"; at: number; id: string }
  | { kind: "playlist.delete"; at: number; id: string; name: string }
  | { kind: "profile"; at: number }
  | { kind: "avatar"; at: number; uri: string | null }
  | { kind: "play"; at: number; row: PlayRow };

/** a queued mutation. `key` coalesces: a newer op with the same key replaces the older one */
export type Op = OpBody & { seq: number; key: string };

export interface SyncResult {
  ok: boolean;
  /** ops left in the outbox */
  pending: number;
  /** ms until the next attempt makes sense (0 = nothing to retry) */
  retryIn: number;
  error?: string;
}
