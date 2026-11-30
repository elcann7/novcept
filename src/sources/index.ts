// the active audio source. nothing routes through it yet: the app still imports services/youtube and
// services/stream directly, so playback behaves exactly as before. when a second source exists, move
// these call sites to `source()` one at a time (the player last, it is the risky one):
//
//   sound:    src/store/player.ts (resolveStream), src/store/library.ts (resolveStream, downloads)
//   radio:    src/store/player.ts, src/store/library.ts (dislike), src/services/{forYou,mixes,wave}.ts (upNext)
//   search:   app/(tabs)/search.tsx, app/category/[id].tsx, src/services/categoryArt.ts, src/home/{PhoneHome,DesktopHome}.tsx,
//             src/services/{importer,squareArt}.ts + app/onboarding.tsx + app/profile.tsx (searchSongs)
//   catalog:  app/collection/[kind]/[id].tsx, src/ui/Shelves.tsx, src/home/*.tsx, src/services/artistPhoto.ts (album/artist/playlist)
//   not in the interface yet (youtube-only): homeFeed, explore, searchArtists, chartArtists, latestRelease, searchSuggestions
import { youtubeSource } from "./youtube";
import type { AudioSource } from "./types";

export type { AudioSource } from "./types";

export const source = (): AudioSource => youtubeSource;
