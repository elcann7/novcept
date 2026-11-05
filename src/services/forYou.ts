// "for you": songs picked from what the user really listens to. each seed (top
// artists, latest listens, latest likes) asks youtube music for its radio; a song
// that several radios agree on ranks higher. songs already heard, artists the user
// keeps skipping, and more than two songs per artist are left out.
import type { Track } from "./types";
import { upNext } from "./youtube";

export interface TasteSignal {
  count: number;
  seed: Track;
  last: number;
}

const SEEDS = 6;
const PER_RADIO = 15;
const SIZE = 24;
const PER_ARTIST = 2;

const DAY = 24 * 60 * 60 * 1000;

/** the tracks whose radios describe the user's taste, best first */
export function tasteSeeds(
  plays: Record<string, TasteSignal>,
  recent: Track[],
  liked: Track[],
  skips: Record<string, number>,
): Track[] {
  // play count, fading over a couple of weeks
  const now = Date.now();
  const artists = Object.values(plays)
    .map((entry) => ({ seed: entry.seed, score: entry.count / (1 + (now - entry.last) / (14 * DAY)) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.seed);
  const picks = [...artists.slice(0, 3), ...recent.slice(0, 2), ...liked.slice(0, 2), ...artists.slice(3)];
  const seen = new Set<string>();
  return picks
    .filter((track) => {
      const artist = track.artists[0]?.name ?? "";
      if (seen.has(track.id) || seen.has(`a:${artist}`) || disliked(artist, plays, skips)) return false;
      seen.add(track.id);
      seen.add(`a:${artist}`);
      return true;
    })
    .slice(0, SEEDS);
}

/** skipped clearly more often than listened to */
const disliked = (artist: string, plays: Record<string, TasteSignal>, skips: Record<string, number>) =>
  (skips[artist] ?? 0) >= 3 && (skips[artist] ?? 0) > (plays[artist]?.count ?? 0) * 2;

export async function buildForYou(
  seeds: Track[],
  heard: Track[],
  plays: Record<string, TasteSignal>,
  skips: Record<string, number>,
): Promise<Track[]> {
  const radios = await Promise.all(seeds.map((seed) => upNext(seed.id).catch(() => [] as Track[])));
  const skip = new Set([...seeds, ...heard].map((track) => track.id));
  const score = new Map<string, { track: Track; score: number }>();
  radios.forEach((radio, r) => {
    radio
      .filter((track) => !skip.has(track.id))
      .slice(0, PER_RADIO)
      .forEach((track, position) => {
        // earlier in the radio = closer to the seed; earlier seeds = stronger taste
        const weight = (1 - position / (PER_RADIO * 1.5)) * (1 - r / (seeds.length * 2));
        const entry = score.get(track.id);
        if (entry) entry.score += weight + 0.5;
        else score.set(track.id, { track, score: weight });
      });
  });
  const perArtist = new Map<string, number>();
  return [...score.values()]
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.track)
    .filter((track) => {
      const artist = track.artists[0]?.name ?? "";
      if (disliked(artist, plays, skips)) return false;
      const count = perArtist.get(artist) ?? 0;
      if (count >= PER_ARTIST) return false;
      perArtist.set(artist, count + 1);
      return true;
    })
    .slice(0, SIZE);
}
