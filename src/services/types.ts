export interface ArtistRef {
  id?: string;
  name: string;
}

export interface Track {
  /** youtube video id */
  id: string;
  title: string;
  artists: ArtistRef[];
  album?: { id?: string; name: string };
  durationMs: number;
  artwork: string;
  explicit?: boolean;
}

export type CollectionKind = "album" | "playlist" | "artist";

export interface CollectionCard {
  kind: CollectionKind;
  id: string;
  title: string;
  subtitle: string;
  artwork: string;
}

export type ShelfItem =
  | { type: "track"; track: Track }
  | { type: "collection"; collection: CollectionCard };

export interface Shelf {
  title: string;
  items: ShelfItem[];
}

export interface Collection {
  kind: CollectionKind;
  id: string;
  title: string;
  subtitle: string;
  artwork: string;
  tracks: Track[];
  /** artist page extras */
  shelves?: Shelf[];
}

export interface SearchResults {
  top?: ShelfItem;
  songs: Track[];
  artists: CollectionCard[];
  albums: CollectionCard[];
  playlists: CollectionCard[];
}

export interface AudioStream {
  url: string;
  mimeType: string;
  contentLength?: number;
  /**
   * exact length from youtube. the files are fragmented mp4 (dash), and avplayer
   * guesses their length from the bitrate of the first fragments: often minutes
   * too long, with silence after the song. this is the length to trust.
   */
  durationS?: number;
  /** epoch ms the url stops working */
  expiresAt: number;
  client: string;
}

export const artistLine = (artists: ArtistRef[]) =>
  artists.map((artist) => artist.name).join(", ");
