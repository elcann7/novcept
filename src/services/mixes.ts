// "made for you" mixes from what the user actually plays and likes: the most played
// artists seed youtube music radios, one mix each. rebuilt once a day.
import type { Track } from "./types";
import { upNext, searchSongs } from "./youtube";

export interface Mix {
  id: string;
  title: string;
  subtitle: string;
  covers: string[];
  tracks: Track[];
}

const MIX_SIZE = 30;
const MAX_MIXES = 4;
/** when there's no history yet, start from what's popular here */
const STARTER_QUERY = "azərbaycan hit mahnılar";

function topArtists(history: Track[], liked: Track[]): { name: string; seed: Track }[] {
  const score = new Map<string, { score: number; seed: Track }>();
  const add = (track: Track, weight: number) => {
    const name = track.artists[0]?.name;
    if (!name) return;
    const entry = score.get(name);
    if (entry) entry.score += weight;
    else score.set(name, { score: weight, seed: track });
  };
  // recent plays count more the more recent they are; likes are a strong signal
  history.forEach((track, i) => add(track, Math.max(1, 3 - i / 20)));
  liked.forEach((track) => add(track, 4));
  return [...score.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, MAX_MIXES)
    .map(([name, entry]) => ({ name, seed: entry.seed }));
}

const artistsOf = (tracks: Track[], skip: string) =>
  [...new Set(tracks.flatMap((track) => track.artists.map((a) => a.name)))]
    .filter((name) => name && name !== skip)
    .slice(0, 2);

export async function buildMixes(history: Track[], liked: Track[]): Promise<Mix[]> {
  let seeds = topArtists(history, liked);
  if (seeds.length === 0) {
    const starters = await searchSongs(STARTER_QUERY).catch(() => []);
    seeds = starters.slice(0, MAX_MIXES).map((seed) => ({ name: seed.artists[0]?.name ?? "", seed }));
  }
  const mixes = await Promise.all(
    seeds.map(async ({ name, seed }, i) => {
      const radio = await upNext(seed.id).catch(() => [] as Track[]);
      if (radio.length < 5) return null;
      const tracks = radio.slice(0, MIX_SIZE);
      const others = artistsOf(tracks, name);
      return {
        id: `mix-${i + 1}`,
        title: `Mix ${i + 1}`,
        subtitle: [name, ...others].filter(Boolean).join(", ") + (others.length ? " və digərləri" : ""),
        covers: [...new Set(tracks.map((track) => track.artwork).filter(Boolean))].slice(0, 4),
        tracks,
      } satisfies Mix;
    }),
  );
  return mixes.filter((mix): mix is Mix => mix !== null);
}
