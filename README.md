# Echo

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
