import { resolveStream } from "../services/stream";
import { album, artist, playlist, search, searchSongs, upNext } from "../services/youtube";
import type { AudioSource } from "./types";

/** the current source: the existing youtube services, unchanged, behind the interface */
export const youtubeSource: AudioSource = {
  id: "youtube",
  search,
  searchSongs,
  resolveStream,
  upNext,
  album,
  artist,
  playlist,
};
