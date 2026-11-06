// what the user doesn't want to hear, from three signals:
// - "bəyənmədim" on a song: never that song again, its artist counts against
// - the songs youtube plays around a disliked one ("its type") get a penalty
// - skipping an artist again and again (more skips than real listens)
import type { Track } from "./types";

export interface TasteState {
  disliked: Record<string, { track: Track; at: number }>;
  artistDislikes: Record<string, number>;
  /** songs near disliked ones, with how many disliked songs they sit next to */
  avoid: Record<string, number>;
  skips: Record<string, number>;
  artistPlays: Record<string, { count: number }>;
}

const artistOf = (track: Track) => track.artists[0]?.name ?? "";

/** an artist the user has turned away from */
export function artistUnwanted(name: string, taste: TasteState): boolean {
  if (!name) return false;
  const plays = taste.artistPlays[name]?.count ?? 0;
  const dislikes = taste.artistDislikes[name] ?? 0;
  const skips = taste.skips[name] ?? 0;
  // two dislikes, or one dislike they haven't made up for with listens
  if (dislikes >= 2 || (dislikes >= 1 && plays < 3)) return true;
  return skips >= 3 && skips > plays * 2;
}

/** the songs to keep out of radios, mixes and "for you" */
export function wantedBy(taste: TasteState): (track: Track) => boolean {
  return (track) =>
    !taste.disliked[track.id] && (taste.avoid[track.id] ?? 0) < 2 && !artistUnwanted(artistOf(track), taste);
}

/** a ranking penalty for songs that are one step from something disliked */
export const avoidPenalty = (track: Track, taste: TasteState) => (taste.avoid[track.id] ?? 0) * 0.6;
