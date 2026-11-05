// "made for you" mixes, like liner's: built only from what the user has really
// listened to. every artist you keep coming back to (3+ full listens, likes help)
// seeds a youtube music radio, one mix each. no history -> no mixes.
import type { Track } from "./types";
import { upNext } from "./youtube";

export interface Mix {
  id: string;
  title: string;
  subtitle: string;
  covers: string[];
  tracks: Track[];
}

export interface ArtistSignal {
  count: number;
  seed: Track;
  last: number;
}

const MIX_SIZE = 30;
const MAX_MIXES = 4;
/** how much listening an artist needs before they get a mix */
export const MIX_THRESHOLD = 3;

export function mixSeeds(plays: Record<string, ArtistSignal>, liked: Track[]): { name: string; seed: Track }[] {
  const score = new Map<string, { score: number; seed: Track }>();
  for (const [name, entry] of Object.entries(plays)) score.set(name, { score: entry.count, seed: entry.seed });
  // a like is worth a listen and a half
  for (const track of liked) {
    const name = track.artists[0]?.name;
    if (!name) continue;
    const entry = score.get(name);
    if (entry) entry.score += 1.5;
    else score.set(name, { score: 1.5, seed: track });
  }
  return [...score.entries()]
    .filter(([, entry]) => entry.score >= MIX_THRESHOLD)
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, MAX_MIXES)
    .map(([name, entry]) => ({ name, seed: entry.seed }));
}

/** progress toward the first mix, for the "keep listening" hint */
export function mixProgress(plays: Record<string, ArtistSignal>): number {
  const best = Math.max(0, ...Object.values(plays).map((entry) => entry.count));
  return Math.min(1, best / MIX_THRESHOLD);
}

const artistsOf = (tracks: Track[], skip: string) =>
  [...new Set(tracks.flatMap((track) => track.artists.map((a) => a.name)))]
    .filter((name) => name && name !== skip)
    .slice(0, 2);

export async function buildMixes(seeds: { name: string; seed: Track }[]): Promise<Mix[]> {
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
