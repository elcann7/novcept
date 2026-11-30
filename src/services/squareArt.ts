// square song artwork for tracks that are music videos. charts and many feeds list the
// video (a 16:9 frame with burned-in text); youtube music also has the song version of
// most of them, with the real square cover. that version is looked up once per track
// (3 searches at a time, only for what is on screen) and remembered in the kv storage.
import { useEffect } from "react";
import { create } from "zustand";
import { readJson, writeJson } from "../store/storage";
import type { Track } from "./types";
import { searchSongs } from "./youtube";

const KEY = (id: string) => `art.v1.${id}`;
const CONCURRENCY = 3;

/** googleusercontent / ggpht covers are square already */
export const isSquareArt = (uri: string) => /googleusercontent|ggpht/.test(uri);

/** resolved covers by track id ("" = looked up, no song version: keep the video frame) */
const useResolved = create<{ map: Record<string, string> }>(() => ({ map: {} }));

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/\b(official|music|video|lyrics?|lyric|audio|hd|4k|visualizer|clip|klip|video)\b/g, " ")
    .replace(/\b(ft|feat|featuring)\b.*$/, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const same = (a: string, b: string) => a.length >= 2 && b.length >= 2 && (a === b || a.includes(b) || b.includes(a));

/** the song version of a video: the same title, the same artist, a similar length */
export function matchSong(track: Track, found: Track[]): Track | null {
  const title = normalize(track.title);
  const artists = track.artists.map((artist) => normalize(artist.name)).filter(Boolean);
  const candidates = found.filter((song) => {
    if (!isSquareArt(song.artwork)) return false;
    const songTitle = normalize(song.title);
    if (!same(title, songTitle)) return false;
    if (!artists.length) return true;
    const line = normalize(song.artists.map((artist) => artist.name).join(" "));
    return artists.some((artist) => same(artist, line)) || song.artists.some((artist) => artists.some((a) => same(a, normalize(artist.name))));
  });
  if (!candidates.length) return null;
  const close = candidates.find(
    (song) => !track.durationMs || !song.durationMs || Math.abs(song.durationMs - track.durationMs) <= 25_000,
  );
  return close ?? candidates[0] ?? null;
}

const pending: Track[] = [];
const queued = new Set<string>();
let running = 0;

function put(id: string, uri: string) {
  useResolved.setState((state) => ({ map: { ...state.map, [id]: uri } }));
}

async function resolve(track: Track) {
  try {
    const found = await searchSongs(`${track.title} ${track.artists[0]?.name ?? ""}`.trim());
    const uri = matchSong(track, found)?.artwork ?? "";
    writeJson(KEY(track.id), uri);
    put(track.id, uri);
  } catch {
    // offline or refused: not remembered, tried again the next time it is on screen
  }
}

function pump() {
  while (running < CONCURRENCY && pending.length) {
    const track = pending.shift()!;
    running++;
    void resolve(track).finally(() => {
      running--;
      queued.delete(track.id);
      pump();
    });
  }
}

/** looks the cover up (memory, kv, then the song search) unless the track already has a square one */
function request(track: Track) {
  if (isSquareArt(track.artwork) || useResolved.getState().map[track.id] !== undefined || queued.has(track.id)) return;
  const saved = readJson<string | null>(KEY(track.id), null);
  if (saved !== null) {
    put(track.id, saved);
    return;
  }
  queued.add(track.id);
  pending.push(track);
  pump();
}

/** the best square cover of a track: the song version's art once found, else its own */
export function useSquareArt(track: Track): string;
export function useSquareArt(track: Track | undefined): string | undefined;
export function useSquareArt(track: Track | undefined): string | undefined {
  const resolved = useResolved((state) => (track ? state.map[track.id] : undefined));
  useEffect(() => {
    if (track) request(track);
  }, [track?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return resolved || track?.artwork;
}

/** tracks with the covers found so far (for queues started from a list) */
export function withSquareArt(tracks: Track[]): Track[] {
  const map = useResolved.getState().map;
  return tracks.map((track) => (map[track.id] ? { ...track, artwork: map[track.id] } : track));
}

/** non-hook read of the best square cover so far (starts the lookup too) */
export function squareArtOf(track: Track): string {
  request(track);
  return useResolved.getState().map[track.id] || track.artwork;
}

/** calls back when a cover for this track id gets resolved; returns the unsubscribe */
export function onSquareArt(id: string, callback: (uri: string) => void): () => void {
  return useResolved.subscribe((state, prev) => {
    const uri = state.map[id];
    if (uri && uri !== prev.map[id]) callback(uri);
  });
}
