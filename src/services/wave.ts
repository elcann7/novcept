// "Dalga": an endless personal radio. what makes it different from a plain radio is a
// dial between familiar and new: "new" means an artist that is not in the user's
// history (plays, recent, likes) or onboarding picks. the first batch is built here
// from the taste seeds; later batches come from the player's radio refill, which
// passes its candidates through blend() (see store/wave.ts and store/radioPolicy.ts).
import type { Track } from "./types";
import { upNext } from "./youtube";
import { avoidPenalty, wantedBy, type TasteState } from "./taste";
import type { WaveNovelty } from "../store/settings";
import type { Key } from "../i18n";

/** share of new artists per level */
export const NOVELTY_RATIO: Record<WaveNovelty, number> = { known: 0.1, balanced: 0.4, fresh: 0.7 };

/** the dial's labels: dictionary keys and the percentage the note shows */
export const NOVELTY_LABEL: Record<WaveNovelty, { title: Key; percent: number }> = {
  known: { title: "wave.known", percent: 10 },
  balanced: { title: "wave.balanced", percent: 40 },
  fresh: { title: "wave.fresh", percent: 70 },
};

const BATCH = 30;
const PER_ARTIST = 2;
const SECOND_HOP = 3;

const norm = (name: string) => name.trim().toLowerCase();
const artistsOf = (track: Track) => track.artists.map((artist) => norm(artist.name)).filter(Boolean);

/** every artist the user has a history with: a track by anyone else is "new" */
export function knownArtistSet(sources: { names: string[]; tracks: Track[] }): Set<string> {
  const known = new Set<string>();
  for (const name of sources.names) if (name) known.add(norm(name));
  for (const track of sources.tracks) for (const name of artistsOf(track)) known.add(name);
  return known;
}

export const isNew = (track: Track, known: Set<string>) => {
  const names = artistsOf(track);
  return names.length > 0 && names.every((name) => !known.has(name));
};

/**
 * picks up to `size` tracks so that about `ratio` of them are new artists, spread
 * evenly (error diffusion, not a block of new then a block of known), at most two
 * songs per artist. whichever side runs dry, the other fills in.
 */
export function blend(candidates: Track[], known: Set<string>, ratio: number, size: number): Track[] {
  const fresh = candidates.filter((track) => isNew(track, known));
  const familiar = candidates.filter((track) => !isNew(track, known));
  const perArtist = new Map<string, number>();
  const take = (pool: Track[]): Track | null => {
    while (pool.length) {
      const track = pool.shift()!;
      const artist = artistsOf(track)[0] ?? "";
      const count = perArtist.get(artist) ?? 0;
      if (count >= PER_ARTIST) continue;
      perArtist.set(artist, count + 1);
      return track;
    }
    return null;
  };
  const out: Track[] = [];
  let owed = 0;
  while (out.length < size && (fresh.length || familiar.length)) {
    owed += ratio;
    const wantNew = owed >= 1;
    const track = wantNew ? (take(fresh) ?? take(familiar)) : (take(familiar) ?? take(fresh));
    if (!track) break;
    if (isNew(track, known)) owed -= 1;
    out.push(track);
  }
  return out;
}

/** the first Dalga batch: radios of the taste seeds, blended to the chosen ratio */
export async function buildWave(
  seeds: Track[],
  heard: Track[],
  taste: TasteState,
  known: Set<string>,
  novelty: WaveNovelty,
): Promise<Track[]> {
  const wanted = wantedBy(taste);
  const ratio = NOVELTY_RATIO[novelty];
  const skip = new Set([...seeds, ...heard].map((track) => track.id));
  const pool = new Map<string, { track: Track; score: number }>();
  const add = (radio: Track[], strength: number) =>
    radio.forEach((track, position) => {
      if (skip.has(track.id) || !wanted(track)) return;
      const score = strength * (1 - position / (radio.length + 10)) - avoidPenalty(track, taste);
      const entry = pool.get(track.id);
      if (entry) entry.score += score + 0.4;
      else pool.set(track.id, { track, score });
    });

  const radios = await Promise.all(seeds.map((seed) => upNext(seed.id).catch(() => [] as Track[])));
  radios.forEach((radio, r) => add(radio, 1 - r / (seeds.length * 2)));

  // a high share of new artists needs more new material than the seeds' own radios
  // give: take a few of the new songs found so far as seeds of their own
  const newFound = () => [...pool.values()].filter((entry) => isNew(entry.track, known));
  if (ratio >= 0.4 && newFound().length < BATCH * ratio * 1.5) {
    const extra: Track[] = [];
    const artists = new Set<string>();
    for (const entry of newFound().sort((a, b) => b.score - a.score)) {
      const artist = artistsOf(entry.track)[0] ?? "";
      if (artists.has(artist)) continue;
      artists.add(artist);
      extra.push(entry.track);
      if (extra.length >= SECOND_HOP) break;
    }
    const more = await Promise.all(extra.map((seed) => upNext(seed.id).catch(() => [] as Track[])));
    more.forEach((radio) => add(radio, 0.6));
  }

  const ranked = [...pool.values()].sort((a, b) => b.score - a.score).map((entry) => entry.track);
  return blend(ranked, known, ratio, BATCH);
}
