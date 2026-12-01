# Novcept design spec (v2, 2026-12-01)

The owner's verdict on v1: fonts, icons, hovers and animations look amateur. The bar is "a person comparing
Novcept with Spotify picks Novcept". Liner (tryliner) is the quality reference **for the level of craft only**:
its code and its look must not be copied (license). Liner's voice is wide, expanded headlines (Roboto Flex
wdth 151), halftone dots, a mint accent. Ours is the opposite on every axis:

| | Liner | Novcept |
|---|---|---|
| headline | wide, expanded | **condensed, tall, poster-like** (NovceptDisplay = Archivo wdth 75) |
| generative art | halftone dots | **concentric rings / ripples** (`src/cover`) |
| accent | mint green | **none: monochrome chrome, colour only from artwork** |

## Foundation (done, use it, don't re-invent)
- `src/ui/fonts.ts`, `src/ui/Text.tsx`: always import `Text`/`TextInput` from `src/ui/Text`. Weight comes from
  `fontWeight`; headlines add `fontFamily: fonts.display` (or spread `type.display / largeTitle / title`).
- `src/ui/theme.ts` `type`: display 44 · largeTitle 34 · title 28 (all display face) · headline 17/600 ·
  body 15 · bodyStrong 15/600 · subhead 14 · caption 12/500 · micro 11/600 +0.4 tracking. **No ad-hoc
  fontSize/fontWeight pairs for headings**: every screen title, section title, hero title, artist/playlist name
  in a header uses a `type.*` token. Body text may tune size only where a token can't fit (e.g. 13 in dense rows).
- `src/ui/icons.tsx`: Phosphor everywhere. `AppIcon` takes an optional `weight`. Active tab = filled, idle = regular.
  Transport (play/pause/skip) = fill. Never mix icon sets.
- `src/ui/motion.ts`: `duration`, `easing`, `spring`, `pressScale`, `enterItem(i)`, `fadeIn`, `HAS_HOVER`.
- `src/ui/Press.tsx`: **the only pressable**. `scale="row" | "tile" | "button"`, `hoverColor` + `baseColor`,
  `haptic="select" | "light" | "medium" | "success"`, children may be `({hovered, pressed}) => …`.
  Use `haptic()` directly for non-press events (like, slider snap).

## Interaction rules
1. Every tappable thing is a `Press`: rows `scale="row"`, cards/tiles `"tile"`, icon buttons/chips `"button"`.
   Remove the old `({pressed}) => opacity` styles.
2. Hover (pointer only, `HAS_HOVER`):
   - list rows: `hoverColor = whiteAlpha(0.06)`, radius `md`; the row's number/artwork swaps to a play glyph on hover
     (track rows with an index); the "..." button appears on hover only (always visible on touch).
   - cards (mixes, playlists, albums, artists): cover lifts `translateY -2` and a 44px white round play button
     rises into the cover's bottom-right corner (opacity 0→1, translateY 8→0, `duration.quick`, `easing.out`).
     Pressing that button plays without navigating.
   - icon buttons: 36-40px circle `whiteAlpha(0.08)` behind the glyph; secondary-coloured glyph turns white.
   - chips: `elevated` → `panel.elevatedHover`.
   - text links ("Hamısını göstər"): secondary → white + underline offset 3.
   - cursor pointer on all of these (Press does it).
3. Haptics (iOS/Android only, Press no-ops on web): tab change `select`, like `success`, play/pause `light`,
   add to playlist `success`, long-press menu `medium`, slider crossing a detent (0 dB, x1.00) `select`.
4. Feedback animations:
   - like: heart scales 1 → 1.28 → 1 on `spring.pop` and switches outline→fill at the peak.
   - play/pause: the glyph cross-fades with a 0.8→1 scale (`duration.quick`), never a hard swap.
   - mini player / bottom bar: track change cross-fades artwork + titles (`fadeIn`), progress bar animates width.
   - progress/seek bars: 3px idle, 5px with a 12px knob on hover/drag (pc); knob always visible while dragging (phone).
5. Entering: sections of home and the first 8 rows of any list use `entering={enterItem(i)}` **on first mount
   only** (not on every re-render/refresh — gate with a ref). Skeletons (existing `Skeleton.tsx`) while loading,
   with a slow 1.2 s shimmer, never spinners in content areas (spinners only inside buttons).
6. Reduced motion: never loop decorative animation; everything built from motion.ts already respects the OS setting.

## Layout and type details
- Section header: `type.title` left, action ("Hamısını göstər") `type.caption` weight 600 secondary right,
  baseline-aligned, 12px below the header to content. 32px between sections (phone), 40px (pc).
- Screen titles (Kitabxana, Axtar, Yarat, Ayarlar, Profil): `type.largeTitle`, left aligned, 16px side padding.
- Playlist / mix / artist header: name in `type.display` (2 lines max, shrink to largeTitle if longer than
  ~22 chars), meta line `subhead`, owner/duration with tabular digits.
- Numbers (durations, counts, track index): tabular (Host Grotesk digits are already tabular), secondary colour.
- Truncation: one line titles `numberOfLines={1}`; never let a title push an icon off-screen.
- Touch targets ≥ 44px. Icon sizes: 24 tab bar / transport secondary, 20 row actions, 28-32 player transport,
  play button glyph 26 in a 56-64 circle.

## Desktop (pc / wide web) specifics
- The right "İndi çalır" panel never shows empty. Hidden when nothing is playing; when playing it can be toggled.
- Home on pc opens with the Dalğa hero full width: ring field (src/cover WaveField) on the right half, the word
  "Dalğa" in `fonts.display` 80-96px, subtitle, a white play button + a tune button. Below: quick grid (3 columns
  at ≥1100px), then shelves with hover-reveal play buttons.
- Top bar: back/forward 32px circles (disabled state dimmed), search field 44px tall, `surface` bg, focus = 1px
  `whiteAlpha(0.3)` ring, placeholder tertiary, a quiet "Ctrl K" hint on the right that focuses it (wire the shortcut).
  No floating home bubble: home lives in the library rail.
- Bottom player bar, idle state: no instruction text. Show the transport dimmed (disabled) and an empty
  artwork placeholder; when playing: artwork 56px radius sm, title `bodyStrong`, artist `caption` secondary
  (artist clickable, underline on hover), heart, transport with the white play circle, progress with times
  (tabular), right side: lyrics, queue, effects, volume (hover-expanding slider), full screen.
- Library panel: rows 56px, active row `whiteAlpha(0.08)`, hover `whiteAlpha(0.05)`; filter chips; collapsed rail
  shows covers only with tooltip names on hover.

## Verification (mandatory)
Web export → SPA server → playwright Edge screenshots (see scratchpad scripts). Phone 390×844@2x and pc
1280×800 + 1600×900. Hover states must be screenshotted (use `page.hover`). Read every PNG and fix what is off
before reporting: alignment, clipping, inconsistent sizes, anything that still looks default.
