// "Sevdiyin ifaçılardan yeni": the newest album or single of the artists the user
// really listens to (onboarding picks, this month's top artists, liked songs),
// from this and last calendar year, newest first. at most 4 artist pages at a time.
import { topArtists } from "../store/plays";
import { useLibrary } from "../store/library";
import { usePicks } from "../store/picks";
import type { CollectionCard } from "./types";
import { latestRelease } from "./youtube";

const MAX_ARTISTS = 12;
const CONCURRENCY = 4;

export const MIN_RELEASES = 3;

/** the artists to look up: picks first, then the month's top, then the most liked */
export function lovedArtists(): { id: string; name: string }[] {
  const out = new Map<string, string>();
  const add = (id: string | null | undefined, name: string) => {
    if (id && name && !out.has(id)) out.set(id, name);
  };
  for (const pick of usePicks.getState().picks) add(pick.id, pick.name);
  try {
    for (const artist of topArtists("month", 12)) add(artist.artistId, artist.artist);
  } catch {
    // no listening log: picks and likes still count
  }
  const likes = new Map<string, { name: string; n: number }>();
  for (const track of useLibrary.getState().liked) {
    const artist = track.artists[0];
    if (!artist?.id) continue;
    const entry = likes.get(artist.id) ?? { name: artist.name, n: 0 };
    entry.n++;
    likes.set(artist.id, entry);
  }
  for (const [id, entry] of [...likes].sort((a, b) => b[1].n - a[1].n)) add(id, entry.name);
  return [...out].slice(0, MAX_ARTISTS).map(([id, name]) => ({ id, name }));
}

/** one release per artist, this or last year, newest first, as cards ("Artist · 2026") */
export async function loadLovedReleases(): Promise<CollectionCard[]> {
  const artists = lovedArtists();
  const minYear = new Date().getFullYear() - 1;
  const found: { card: CollectionCard; year: number }[] = [];
  for (let i = 0; i < artists.length; i += CONCURRENCY) {
    const batch = await Promise.all(artists.slice(i, i + CONCURRENCY).map((artist) => latestRelease(artist.id).catch(() => null)));
    for (const release of batch) if (release && release.year >= minYear) found.push(release);
  }
  const seen = new Set<string>();
  return found
    .sort((a, b) => b.year - a.year)
    .filter(({ card }) => !seen.has(card.id) && seen.add(card.id))
    .map(({ card, year }) => ({ ...card, subtitle: `${card.subtitle} · ${year}` }));
}
