# Novcept

A cross-platform music player built for speed, real-time audio acoustics, and seamless sync across **iOS**, **Android**, and **Windows**.

<p align="center">
  <img src="docs/screenshots/home.jpg" alt="Novcept Home & Your Wave" width="100%" />
</p>

## Downloads

Grab the latest builds from [**Releases**](https://github.com/elcann7/novcept/releases/latest):

| Platform | Package | Install |
| :--- | :--- | :--- |
| **Android** | `Novcept-Android-Release.apk` | Download and install directly on Android 10+ |
| **iOS** | `Novcept-Release.ipa` | Sideload via AltStore / SideStore / Sideloadly (iOS 16.4+) |

## Highlights

- **Your Wave & Daily Mixes** — Adaptive personal radio and 6 daily mixes driven by listening history, favorites, and independent **More like this (`👍`) / Less like this (`👎`)** taste tuning (kept separate from Liked Songs).
- **Real-Time Native Audio DSP (`modules/novcept-audio`)**
  - **iOS (`Swift` + `AVAudioEngine`):** `AVAudioUnitReverb` + `AVAudioUnitDelay` pre-delay (Mix, Room Size, Decay), 10-Band parametric `AVAudioUnitEQ`, linked vinyl varispeed & independent semitone pitch, 8-track LRU prefetch cache, Dynamic Island & Lock Screen controls.
  - **Android (`Kotlin` + `MediaPlayer` + `AudioEffect`):** Auxiliary `EnvironmentalReverb` / `PresetReverb`, hardware `Equalizer`, `PlaybackParams` speed & pitch, `ForegroundService` with Lock Screen `MediaStyle` notification card, headphone-unplug pause, and 8-track LRU prefetch cache.
- **Time-Synced Lyrics** — Smooth staggered wave-glide lyrics with tap-to-seek and manual timing offset (`-0.5s / +0.5s`).
- **Best Parts Mode** — Automatically detects and jumps straight to the chorus/hook of each track.
- **Rotating Genre Hubs** — Dedicated Browse genre pages (`Pop`, `Hip-hop`, `Azərbaycan`, `Türkçe pop`, `Electronic`, `Rock`, `R&B`, `Chill`) with fresh shuffled mixes on every visit.
- **Offline Downloads & Smart Cache** — Save tracks for offline listening with configurable cache limits.
- **Bidirectional Cloud Sync** — Sign in with `@username` or email (Supabase) to sync playlists, Liked Songs, taste signals, profile avatar/banner, and listening stats across devices.

## Screenshots

<p align="center">
  <img src="docs/screenshots/lyrics.jpg" alt="Time-Synced Lyrics" width="49%" />
  <img src="docs/screenshots/fx.jpg" alt="Playback FX & Hall Reverb" width="49%" />
</p>

## Tech Stack

- **Mobile:** Expo SDK 58 · React Native 0.88 · Expo Router (`NativeTabs` Liquid Glass on iOS 26, docked pill tab bar on Android) · Zustand · SQLite · Supabase
- **Native Audio Module:** Custom Expo Module (`modules/novcept-audio`) in Swift (`AVAudioEngine`) & Kotlin (`MediaPlayer` + `ForegroundService` + `AudioEffect`)
- **CI/CD:** GitHub Actions automated builds for unsigned iOS `.ipa` (`macos-26`) and signed release Android `.apk` (`ubuntu-latest`)

## Local Development

```bash
npm install --legacy-peer-deps
npm run typecheck
npm start
```

Configure Supabase credentials via environment variables:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

## License

MIT © Elcan Safarli
