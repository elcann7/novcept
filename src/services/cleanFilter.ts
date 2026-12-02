// Shared music hygiene filters for Novcept Desktop Home, Radio, and Search.
// Blocks non-song YouTube spam (Happy Birthday trap, 1-hour Deep Work videos,
// TikTok sped-up edits, Bollywood/regional video spam, and bogus @handle artist profiles).
import type { CollectionCard, Track } from "./types";

const REGIONAL_SPAM =
  /dilruba|guzarish|veezha|kalyani|alfaaz|bollywood|punjabi|bhojpuri|t-series|telugu|tamil|kannada|malayalam|hindi song|lyrical video|full video song/i;

const NON_SONG_SPAM =
  /happy birthday|deep work|study music|sleep music|rain sounds|white noise|brown noise|ambient productivity|work music|meditation music|focus music|relaxing music|\b(1|2|3|4|5|8|10)\s*hours?\b|full album|playlist mix|megamix|dj set|nonstop|karaoke|ringtone|official trailer|tiktok compilation|8d audio|dancehall,\s*amapiano/i;

const LOW_EFFORT_EDIT =
  /\b(sped up|speed up|slowed\s*\+?\s*(reverb|and reverb)|nightcore|type beat|bass boosted)\b|\[free\]|\(free\)/i;

export function isCleanMusicTrack(track: Track, options?: { allowEdits?: boolean; maxMinutes?: number }): boolean {
  if (!track?.id || !track?.title) return false;
  const hay = `${track.title} ${track.artists.map((a) => a.name).join(" ")}`;
  if (REGIONAL_SPAM.test(hay)) return false;
  if (NON_SONG_SPAM.test(hay)) return false;
  if (!options?.allowEdits && LOW_EFFORT_EDIT.test(hay)) return false;
  const maxMs = (options?.maxMinutes ?? 11) * 60_000;
  if (track.durationMs > 0 && (track.durationMs < 45_000 || track.durationMs > maxMs)) return false;
  return true;
}

export function isRealArtistCard(card: CollectionCard): boolean {
  if (!card?.id || !card?.title) return false;
  const sub = (card.subtitle ?? "").toLowerCase();
  if (sub.startsWith("profile") || sub.includes("@")) return false;
  return true;
}
