// "made for you" mixes, like liner's: built only from what the user has really
// listened to. every artist you keep coming back to (3+ full listens, likes help)
// seeds a youtube music radio, one mix each. no history -> no mixes.
import type { Track } from "./types";
import { upNext } from "./youtube";
import { artistUnwanted, avoidPenalty, wantedBy, type TasteState } from "./taste";
import type { T } from "../i18n";

export interface Mix {
  id: string;
  /** the artist the mix is built around; the title and subtitle are made from it at render time (see mixTitle) */
  artist: string;
  /** up to two more artists heard in it */
  others: string[];
  covers: string[];
  tracks: Track[];
}

export interface ArtistSignal {
  count: number;
  seed: Track;
  last: number;
}

const MIX_SIZE = 30;
const MAX_MIXES = 6;
/** how much listening an artist needs before they get a mix */
export const MIX_THRESHOLD = 3;

export function mixSeeds(plays: Record<string, ArtistSignal>, liked: Track[], taste?: TasteState): { name: string; seed: Track }[] {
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
    .filter(([name, entry]) => entry.score >= MIX_THRESHOLD && !(taste && artistUnwanted(name, taste)))
    .sort((a, b) => b[1].score - a[1].score)
    .slice(0, MAX_MIXES)
    .map(([name, entry]) => ({ name, seed: entry.seed }));
}

const artistsOf = (tracks: Track[], skip: string) =>
  [...new Set(tracks.flatMap((track) => track.artists.map((a) => a.name)))]
    .filter((name) => name && name !== skip)
    .slice(0, 2);

export async function buildMixes(seeds: { name: string; seed: Track }[], taste?: TasteState): Promise<Mix[]> {
  const wanted = taste ? wantedBy(taste) : () => true;
  const mixes = await Promise.all(
    seeds.map(async ({ name, seed }, i) => {
      const radio = (await upNext(seed.id).catch(() => [] as Track[])).filter(wanted);
      if (radio.length < 5) return null;
      // songs next to something you disliked drift to the back of the mix
      const ranked = taste
        ? radio
            .map((track, position) => ({ track, rank: position + avoidPenalty(track, taste) * 15 }))
            .sort((a, b) => a.rank - b.rank)
            .map((entry) => entry.track)
        : radio;
      const tracks = ranked.slice(0, MIX_SIZE);
      const others = artistsOf(tracks, name);
      return {
        id: `mix-${i + 1}`,
        artist: name,
        others,
        covers: [...new Set(tracks.map((track) => track.artwork).filter(Boolean))].slice(0, 4),
        tracks,
      } satisfies Mix;
    }),
  );
  return mixes.filter((mix): mix is Mix => mix !== null);
}

/** "<artist> Mix", in the language in effect: the title is never stored */
export const mixTitle = (mix: Mix, t: T) => t("mix.title", { artist: mix.artist });

/** "A, B and more" */
export function mixSubtitle(mix: Mix, t: T) {
  const names = [mix.artist, ...mix.others].filter(Boolean).join(", ");
  return mix.others.length ? t("mix.andMore", { names }) : names;
}
