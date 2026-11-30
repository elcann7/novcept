// where songs come from. Novcept keeps only metadata and video ids; the sound itself is fetched
// on the phone from a source. today that is YouTube Music. a licensed source (Apple MusicKit)
// can be added later behind this same interface without touching the library, profile or sync.
import type { AudioStream, Collection, SearchResults, Track } from "../services/types";

export interface AudioSource {
  /** stable name, stored with nothing yet (track ids are the source's own ids) */
  readonly id: "youtube";

  // ---- search ----
  search(query: string): Promise<SearchResults>;
  searchSongs(query: string): Promise<Track[]>;

  // ---- sound ----
  /** a playable url for one track (expires: see AudioStream.expiresAt) */
  resolveStream(trackId: string): Promise<AudioStream>;

  // ---- metadata ----
  /** what plays next, in the same taste (radio) */
  upNext(trackId: string): Promise<Track[]>;
  album(id: string): Promise<Collection>;
  artist(id: string): Promise<Collection>;
  playlist(id: string): Promise<Collection>;
}
