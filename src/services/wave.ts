// Your Wave personal station engine (identical algorithm to Novcept-PC/src/services/wave.ts).
import type { PlayLogEntry, Track } from "../types/music";
import { fetchRadioTracks } from "./catalog";

export type Discovery = "familiar" | "balanced" | "fresh";

export const MOOD_STATIONS: Record<string, number> = {
  "late-night": 30881,
  focus: 38225,
  chill: 40822,
  energetic: 30951,
  melancholy: 39051,
};

interface ArtistAffinity {
  key: string;
  name: string;
  artistId?: string;
  score: number;
}

export interface Taste {
  artists: ArtistAffinity[];
  artistScore: Map<string, number>;
  likedIds: Set<string>;
  dislikedIds: Set<string>;
  dislikedArtists: Set<string>;
  known: { track: Track; score: number }[];
  knownIds: Set<string>;
  skipped: Set<string>;
}

const DAY = 86_400_000;

export function artistKey(name: string): string {
  return (name || "")
    .toLowerCase()
    .split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b|\bwith\b)\s*/)[0]!
    .trim();
}

export function buildTaste(
  liked: Track[],
  recent: Track[],
  playLog: PlayLogEntry[],
  onboardingArtists: string[] = [],
  disliked: Track[] = [],
  tasteLiked: Track[] = [],
): Taste {
  const now = Date.now();
  const artists = new Map<string, ArtistAffinity>();
  const trackScore = new Map<string, number>();
  const tracks = new Map<string, Track>();
  const dislikedIds = new Set(disliked.map((t) => t.id));
  const likedIds = new Set(
    [...tasteLiked, ...liked].filter((t) => !dislikedIds.has(t.id)).map((t) => t.id),
  );

  const addArtist = (name: string, artistId: string | undefined, w: number) => {
    const key = artistKey(name);
    if (!key) return;
    const cur = artists.get(key) ?? { key, name, score: 0 };
    cur.score += w;
    if (!cur.artistId && artistId?.startsWith("dz-art-")) cur.artistId = artistId;
    artists.set(key, cur);
  };

  // Explicit Thumbs-Up taste signals (separate from Liked Songs / Favorites) carry highest recommendation weight
  tasteLiked.forEach((t, i) => {
    if (dislikedIds.has(t.id)) return;
    tracks.set(t.id, t);
    trackScore.set(t.id, (trackScore.get(t.id) ?? 0) + 5);
    addArtist(t.artist, t.artistId, i < 50 ? 5 : 3);
  });
  liked.forEach((t, i) => {
    if (dislikedIds.has(t.id)) return;
    if (!tracks.has(t.id)) tracks.set(t.id, t);
    trackScore.set(t.id, (trackScore.get(t.id) ?? 0) + 3);
    addArtist(t.artist, t.artistId, i < 40 ? 3 : 2);
  });
  disliked.forEach((t) => {
    trackScore.set(t.id, (trackScore.get(t.id) ?? 0) - 6);
    addArtist(t.artist, t.artistId, -5);
  });
  recent.forEach((t) => {
    if (!dislikedIds.has(t.id) && !tracks.has(t.id)) tracks.set(t.id, t);
  });
  for (const e of playLog) {
    if (dislikedIds.has(e.trackId)) continue;
    const decay = Math.pow(0.5, Math.max(0, now - e.at) / DAY / 45);
    const heard = e.durationS > 0 ? Math.min(1, e.playedMs / 1000 / e.durationS) : 0.5;
    const w = heard >= 0.6 ? 1 : heard >= 0.35 ? 0.35 : -0.7;
    trackScore.set(e.trackId, (trackScore.get(e.trackId) ?? 0) + w * decay);
    addArtist(e.artist, e.artistId, w * decay);
  }
  onboardingArtists.forEach((name) => addArtist(name, undefined, 1.5));

  const artistScore = new Map<string, number>();
  const dislikedArtists = new Set<string>();
  artists.forEach((a) => {
    artistScore.set(a.key, a.score);
    if (a.score < 0) dislikedArtists.add(a.key);
  });

  const known: { track: Track; score: number }[] = [];
  const skipped = new Set<string>(dislikedIds);
  tracks.forEach((track, id) => {
    if (dislikedIds.has(id)) return;
    if (dislikedArtists.has(artistKey(track.artist)) && !likedIds.has(id)) return;
    const s = trackScore.get(id) ?? 0;
    if (s > 0) known.push({ track, score: s });
    else if (s < 0) skipped.add(id);
  });
  trackScore.forEach((s, id) => {
    if (s < 0) skipped.add(id);
  });
  known.sort((a, b) => b.score - a.score);

  return {
    artists: [...artists.values()].filter((a) => a.score > 0).sort((a, b) => b.score - a.score),
    artistScore,
    likedIds,
    dislikedIds,
    dislikedArtists,
    known,
    knownIds: new Set(known.map((k) => k.track.id)),
    skipped,
  };
}

function weightedPick<T>(items: T[], weight: (t: T) => number, n: number): T[] {
  const pool = items.map((item) => ({ item, w: Math.max(0.0001, weight(item)) }));
  const out: T[] = [];
  while (out.length < n && pool.length) {
    const total = pool.reduce((s, p) => s + p.w, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      r -= pool[idx]!.w;
      if (r <= 0) break;
    }
    out.push(pool[idx]!.item);
    pool.splice(idx, 1);
  }
  return out;
}

function dedupe(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const sig = new Set<string>();
  return tracks.filter((t) => {
    const s = `${t.title.toLowerCase().trim()}|${artistKey(t.artist)}`;
    if (seen.has(t.id) || sig.has(s)) return false;
    seen.add(t.id);
    sig.add(s);
    return true;
  });
}

function arrange(known: Track[], fresh: Track[]): Track[] {
  const out: Track[] = [];
  const total = known.length + fresh.length;
  const step = known.length ? total / known.length : Infinity;
  let k = 0;
  let f = 0;
  for (let i = 0; i < total; i++) {
    const wantKnown = k < known.length && (f >= fresh.length || i >= Math.round(k * step + step / 2) - 1);
    out.push(wantKnown ? known[k++]! : fresh[f++]!);
  }
  for (let i = 1; i < out.length; i++) {
    if (artistKey(out[i]!.artist) !== artistKey(out[i - 1]!.artist)) continue;
    const j = out.findIndex((t, idx) => idx > i && artistKey(t.artist) !== artistKey(out[i - 1]!.artist));
    if (j > 0) [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export async function generateWave(opts: {
  mood: string;
  discovery: Discovery;
  taste: Taste;
  exclude?: Set<string>;
  fallback: Track[];
  size?: number;
}): Promise<Track[]> {
  const { mood, discovery, taste, fallback } = opts;
  const exclude = opts.exclude ?? new Set<string>();
  const size = opts.size ?? 30;
  const affinity = (t: Track) => taste.artistScore.get(artistKey(t.artist)) ?? 0;
  const isBlocked = (t: Track) =>
    taste.dislikedIds.has(t.id) || taste.dislikedArtists.has(artistKey(t.artist)) || affinity(t) < 0;

  let candidates: Track[] = [];
  const station = MOOD_STATIONS[mood];
  if (station) {
    candidates = await fetchRadioTracks({ radioId: station }).catch(() => []);
  } else {
    let seeds: { name: string; artistId?: string }[] = weightedPick(
      taste.artists.slice(0, discovery === "familiar" ? 6 : 12),
      (a) => a.score,
      discovery === "fresh" ? 5 : 4,
    );
    if (!seeds.length) {
      const names = new Map<string, { name: string; artistId?: string }>();
      for (const t of fallback) {
        if (isBlocked(t)) continue;
        const key = artistKey(t.artist);
        if (key && !names.has(key)) names.set(key, { name: t.artist, artistId: t.artistId });
        if (names.size >= 4) break;
      }
      seeds = [...names.values()];
    }
    const results = await Promise.allSettled(
      seeds.map((s) => fetchRadioTracks({ artistId: s.artistId, artist: s.name })),
    );
    candidates = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  }

  candidates = dedupe(candidates).filter(
    (t) => !exclude.has(t.id) && !taste.skipped.has(t.id) && !isBlocked(t),
  );

  const knownShare = { familiar: 0.5, balanced: 0.25, fresh: 0.05 }[discovery];
  const nKnown = station ? 0 : Math.round(size * knownShare);
  const known = weightedPick(
    taste.known.filter((k) => !exclude.has(k.track.id) && !isBlocked(k.track)),
    (k) => k.score,
    nKnown,
  ).map((k) => k.track);
  const knownIds = new Set(known.map((t) => t.id));

  const rank = (t: Track) => {
    const s = Math.max(0, affinity(t));
    if (discovery === "familiar") return 0.15 + s * 3.5;
    if (discovery === "balanced") return 1 + s * 1.4;
    return s > 0 || taste.knownIds.has(t.id) ? 0.2 : 1.6;
  };
  const fresh = weightedPick(
    candidates.filter((t) => !knownIds.has(t.id) && (discovery !== "fresh" || !taste.knownIds.has(t.id))),
    rank,
    size - known.length,
  );

  const wave = arrange(known, fresh);
  if (wave.length) return wave;
  const cleanFallback = dedupe(fallback).filter((t) => !exclude.has(t.id) && !isBlocked(t));
  if (cleanFallback.length) return cleanFallback.slice(0, size);
  return dedupe(fallback).filter((t) => !exclude.has(t.id) && !taste.dislikedIds.has(t.id)).slice(0, size);
}
