// turns "the store changed" into sync ops. pure: the runtime feeds it zustand's previous/next state,
// the simulation feeds it plain arrays. nothing here knows about react native.
import type { LocalProfile, OpBody, SyncPlaylist, Track } from "./types";

/** likes: the list changed (newest first). new ids are likes, missing ids are unlikes */
export function diffLikes(prev: Track[], next: Track[], at: number): OpBody[] {
  if (prev === next) return [];
  const before = new Set(prev.map((track) => track.id));
  const after = new Set(next.map((track) => track.id));
  const ops: OpBody[] = [];
  // newest first in the list: keep that order through `at`, so other devices sort the same way
  next.forEach((track, index) => {
    if (!before.has(track.id)) ops.push({ kind: "like", at: at - index, track });
  });
  for (const track of prev) if (!after.has(track.id)) ops.push({ kind: "unlike", at, track });
  return ops;
}

/** playlists: every mutation in the store replaces the playlist object, so a new reference = changed */
export function diffPlaylists(prev: SyncPlaylist[], next: SyncPlaylist[], at: number): OpBody[] {
  if (prev === next) return [];
  const before = new Map(prev.map((playlist) => [playlist.id, playlist]));
  const after = new Set(next.map((playlist) => playlist.id));
  const ops: OpBody[] = [];
  for (const playlist of next) if (before.get(playlist.id) !== playlist) ops.push({ kind: "playlist", at: playlist.updatedAt || at, id: playlist.id });
  for (const playlist of prev) if (!after.has(playlist.id)) ops.push({ kind: "playlist.delete", at, id: playlist.id, name: playlist.name });
  return ops;
}

export function diffProfile(prev: LocalProfile, next: LocalProfile, at: number): OpBody[] {
  const ops: OpBody[] = [];
  if (prev.displayName !== next.displayName || prev.handle !== next.handle) ops.push({ kind: "profile", at });
  if (prev.avatarUri !== next.avatarUri) ops.push({ kind: "avatar", at, uri: next.avatarUri });
  return ops;
}
