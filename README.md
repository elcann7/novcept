<p align="center">
  <img src="assets/icon.png" alt="Novcept Logo" width="88" style="border-radius: 20px;" />
</p>

<h1 align="center">Novcept</h1>

<p align="center">
  A cross-platform music player built for speed, real-time audio acoustics, and seamless sync across <strong>Windows</strong>, <strong>Android</strong>, and <strong>iOS</strong>.<br />
  <a href="https://novcept.com"><strong>novcept.com</strong></a> · <a href="https://github.com/elcann7/novcept/releases/latest"><strong>Latest Release</strong></a>
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="Novcept Home & Your Wave" width="100%" />
</p>

## Downloads

All three platforms are published on [**GitHub Releases**](https://github.com/elcann7/novcept/releases/latest):

| Platform | Package | Requirements |
| :--- | :--- | :--- |
| **Windows (PC)** | `Novcept-Setup-*.exe` | Windows 10 / 11 (x64) |
| **Android** | `Novcept-Android-Release.apk` | Android 10+ |
| **iOS (iPhone)** | `Novcept-Release.ipa` | iOS 16.4+ (sideloaded) |

## Installation Guide

### Windows (PC)
1. Download `Novcept-Setup-*.exe` from [Releases](https://github.com/elcann7/novcept/releases/latest).
2. Run the installer (if Windows SmartScreen appears, click **More info → Run anyway**).
3. Launch **Novcept** and optionally sign in with your `@username` or email to sync across devices.

### Android
1. Download `Novcept-Android-Release.apk` on your Android phone from [Releases](https://github.com/elcann7/novcept/releases/latest).
2. Tap the `.apk` file and allow **Install unknown apps** for your browser / file manager if prompted.
3. Open **Novcept** — Lock Screen media controls, background playback, Reverb, and 10-Band EQ work out of the box.

### iOS (iPhone — Sideloading)
Because Novcept is distributed outside the App Store, install the `.ipa` using **SideStore** (recommended — refreshes directly on your iPhone over Wi-Fi) or **AltStore / Sideloadly**:

1. Download `Novcept-Release.ipa` from [Releases](https://github.com/elcann7/novcept/releases/latest).
2. Install **SideStore** (or **AltStore** / **Sideloadly**) using a PC/Mac for the initial setup.
3. Open **SideStore** / **AltStore** on your iPhone → **My Apps → `+`** → select `Novcept-Release.ipa`.
4. Go to **Settings → General → VPN & Device Management** → trust your Apple ID developer certificate.
5. **7-Day Refresh Rule:** Free Apple IDs sign sideloaded apps for **7 days**. Once a week, tap **Refresh All** inside SideStore (or reconnect to AltServer / Sideloadly) to renew the signature without losing any playlists, settings, or offline tracks.

## Features

- **Your Wave & Daily Mixes** — Adaptive personal radio and 6 daily mixes driven by listening history, favorites, and independent **More like this (`👍`) / Less like this (`👎`)** taste signals (kept separate from Liked Songs).
- **Real-Time Native Audio DSP (`modules/novcept-audio`)**
  - **iOS (`Swift` + `AVAudioEngine`):** `AVAudioUnitReverb` + `AVAudioUnitDelay` pre-delay (Mix, Room Size, Decay), 10-Band parametric `AVAudioUnitEQ`, linked vinyl varispeed & independent semitone pitch, 8-track LRU prefetch cache, Dynamic Island & Lock Screen controls.
  - **Android (`Kotlin` + `MediaPlayer` + `AudioEffect`):** Auxiliary `EnvironmentalReverb` / `PresetReverb`, hardware `Equalizer`, `PlaybackParams` speed & pitch, `ForegroundService` with Lock Screen `MediaStyle` notification card, headphone-unplug pause, and 8-track LRU prefetch cache.
  - **Windows (`Electron` + Web Audio):** Convolution Hall Reverb, 10-Band EQ, linked/unlinked varispeed & pitch, Mini-Player, and Discord Rich Presence.
- **Time-Synced Lyrics** — Smooth staggered wave-glide lyrics with tap-to-seek and manual timing offset (`-0.5s / +0.5s`).
- **Best Parts Mode** — Automatically detects and jumps straight to the chorus/hook of each track.
- **Rotating Genre Hubs** — Dedicated Browse genre pages (`Pop`, `Hip-hop`, `Azərbaycan`, `Türkçe pop`, `Electronic`, `Rock`, `R&B`, `Chill`) with fresh shuffled mixes on every visit.
- **Offline Downloads & Smart Cache** — Save tracks locally with configurable cache caps.
- **Bidirectional Cloud Sync** — Sign in with `@username` or email (Supabase) to sync playlists, Liked Songs, taste signals, profile avatar/banner, and listening stats across PC, iPhone, and Android.

## Screenshots

<p align="center">
  <img src="docs/screenshots/lyrics.png" alt="Fullscreen Time-Synced Lyrics" width="49%" />
  <img src="docs/screenshots/fx.png" alt="Playback FX & Hall Reverb" width="49%" />
</p>
<p align="center">
  <img src="docs/screenshots/genre.png" alt="Rotating Genre Hub" width="49%" />
  <img src="docs/screenshots/profile.png" alt="Profile & Listening Activity" width="49%" />
</p>

## Tech Stack

- **Mobile:** Expo SDK 58 · React Native 0.88 · Expo Router (`NativeTabs` Liquid Glass on iOS 26, docked pill tab bar on Android) · Zustand · SQLite · Supabase
- **Desktop:** Electron · React 19 · TypeScript · Tailwind CSS · Framer Motion · Web Audio DSP
- **Native Audio Module:** Custom Expo Module (`modules/novcept-audio`) in Swift (`AVAudioEngine`) & Kotlin (`MediaPlayer` + `ForegroundService` + `AudioEffect`)
- **CI/CD:** GitHub Actions automated builds for unsigned iOS `.ipa` (`macos-26`) and release Android `.apk` (`ubuntu-latest`)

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

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see the [LICENSE](LICENSE) file for details.
