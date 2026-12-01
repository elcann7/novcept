# Novcept

Personal iOS music player (Expo SDK 58 + expo-router). Catalog from YouTube Music
(youtubei.js), streams via a custom player request (VISIONOS client), lyrics from LRCLIB.

## Run
- `npm run go` — Expo Go (expo-audio fallback: speed + crossfade, no reverb/EQ)
- `npm run dev` — dev build with the native `EchoAudio` module (AVAudioEngine: two decks,
  crossfade, time-pitch, 10-band EQ, reverb)
- IPA: `.github/workflows/ios-ipa.yml` (unsigned, sideload)

## Structure
- `app/(tabs)` — Əsas, Axtar, Kitabxana, Yarat (NativeTabs on iOS, JS tabs elsewhere)
- `app/` stack routes — player (modal), effects / track-menu / add-to-playlist (form sheets),
  menu (side drawer), playlist/[id], add-songs/[addTo], category/[id], list/[kind], mix/[id],
  collection/[kind]/[id], settings, stats
- `src/services` — youtube, stream, lyrics, mixes, importer (Spotify / Apple Music / YouTube links)
- `src/store` — zustand: player, library, playlists, mixes, settings
- `modules/echo-audio` — native Swift engine + Expo Go and web fallbacks

## PC layout (web, window >= 820px)
A panelled app window (`src/ui/desktop/`): top bar (history, home, search pill, settings, avatar),
library panel on the left (collapsible), the page in the middle with a tint taken from its cover,
a now-playing panel on the right (>= 1200px, toggled from the player bar) and one player bar at
the bottom. There is no bottom tab bar on PC; "Yarat" is the `+` in the library header.
The phone layout and palette are unchanged (`IS_PC` in `src/ui/theme.ts` picks the palette at load).
Build for the Electron wrapper (`../Echo-PC`): `npx expo export -p web`, then `npm run pack` there.

## Identity
The app is called Novcept (novcept.com); it used to be Echo. Android package is `com.novcept.app`,
the URL schemes are `novcept` and `echo` (old links keep working). The iOS `bundleIdentifier`
stays `com.elcann7.echo` on purpose: changing it installs a second app on the iPhone and the
local library would not follow. Internal names (`EchoAudio`, `modules/echo-audio`, `echo-plays.db`,
`echo.*` web storage keys) are kept too, renaming storage would wipe saved data.
Brand files: `assets/brand/` (mark, wordmark, explorations).
