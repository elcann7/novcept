import { createElement, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { router, usePathname } from "expo-router";
import { Text, TextInput } from "../Text";
import { AppIcon, type IconName } from "../icons";
import { Artwork } from "../components";
import { Press } from "../Press";
import { duration, easing } from "../motion";
import { useLyrics } from "../player/LyricsView";
import { Backdrop } from "./Backdrop";
import { NovceptLogo, accentFromRgb } from "./NovceptBrand";
import { NovceptEqPopover, NovceptFxPopover, NovceptQueuePopover } from "./NovceptAudioPopovers";
import { DeskContextMenuHost } from "./PlaylistContextMenu";
import { ArtistLinks, CLEAR, DeskSlider, ExtraIcon, HeartButton, IconBtn, PlayPauseMorph, Rise, Tip } from "./deskKit";
import { colors, formatTime, radius, type, whiteAlpha } from "../theme";
import { activeLine } from "../../services/lyrics";
import { EchoAudio } from "../../../modules/echo-audio";
import { NORMAL_EFFECTS, usePlayer } from "../../store/player";
import { useSettings } from "../../store/settings";
import { useT } from "../../i18n";
import {
  BAR_H,
  RIGHT_MIN_WINDOW,
  RIGHT_W,
  TOP_H,
  desktopFlags,
  OVERLAY_ROUTES,
  shade,
  useCoverColor,
  useDeskSearch,
  usePageArt,
  usePanels,
  useVolume,
} from "./desktop";

// Novcept PC shell:
// - Floating glass left capsule (compact 64px, breathing 10px off the edge, zero Liner thumbnail stack)
// - Calm frameless top bar (back/forward + single clean Search Ctrl+K)
// - Edge-to-edge dynamic studio atmosphere + Floating Matte Player Dock with Speed/Pitch/Reverb & 10-Band EQ.

const PANEL_TINT = "rgba(12,12,15,0.72)";
const DRAG_REGION = { WebkitAppRegion: "drag" } as object;
const NO_DRAG = { WebkitAppRegion: "no-drag" } as object;
const IS_ELECTRON = typeof navigator !== "undefined" && /Electron/i.test(navigator.userAgent);

function useBasePath() {
  const path = usePathname();
  const last = useRef(path);
  if (!OVERLAY_ROUTES.has(path)) last.current = path;
  return last.current;
}

// global web css + crisp Plus Jakarta Sans & Inter fonts so desktop headings breathe cleanly
function useWebChrome() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap";
    document.head.appendChild(link);

    const style = document.createElement("style");
    style.textContent = `
      *:focus { outline: none; }
      *:focus-visible { outline: 2px solid ${whiteAlpha(0.5)}; outline-offset: 2px; border-radius: 6px; }
      input:focus-visible, textarea:focus-visible { outline: none; }
      body, #root, div, span, input, button { font-family: 'Inter', system-ui, -apple-system, sans-serif; }
      body, #root { background: #09090B; -webkit-font-smoothing: antialiased; }
      [style*="NovceptDisplay"], [style*="BigShoulders"] { font-family: 'Plus Jakarta Sans', 'Inter', system-ui, sans-serif !important; letter-spacing: -0.03em !important; }
      [style*="NovceptText"] { font-family: 'Inter', system-ui, -apple-system, sans-serif !important; }
      [style*="onicons" i], [style*="ionicons" i] { font-family: ionicons !important; }
      .nv-mix-card { transition: border-color 180ms cubic-bezier(0.22,1,0.36,1); }
      .nv-mix-card:hover { border-color: rgba(255,255,255,0.26) !important; }
      .nv-mix-zoom { transition: transform 320ms cubic-bezier(0.22,1,0.36,1); will-change: transform; }
      .nv-mix-card:hover .nv-mix-zoom { transform: scale(1.045); }
      .nv-mix-num { transition: opacity 140ms ease; }
      .nv-mix-card:hover .nv-mix-num { opacity: 0 !important; }
      img { -webkit-user-drag: none; user-drag: none; }
      .nv-drag-rail { scrollbar-width: none; -ms-overflow-style: none; }
      .nv-drag-rail * { -webkit-user-drag: none; user-select: none; }
      .nv-drag-rail::-webkit-scrollbar { display: none; }
      ::selection { background: ${whiteAlpha(0.28)}; }
      *::-webkit-scrollbar { width: 8px; height: 8px; }
      *::-webkit-scrollbar-track, *::-webkit-scrollbar-corner { background: transparent; }
      *::-webkit-scrollbar-thumb { background: transparent; border-radius: 99px; }
      *:hover::-webkit-scrollbar-thumb { background: ${whiteAlpha(0.14)}; }
      *::-webkit-scrollbar-thumb:hover { background: ${whiteAlpha(0.28)}; }
    `;
    document.head.appendChild(style);
    return () => {
      link.remove();
      style.remove();
    };
  }, []);
}

// ---------------------------------------------------------------- floating left capsule (Novcept signature)

function RailBtn({
  icon,
  label,
  active,
  accent,
  ink,
  onPress,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  accent: string;
  ink: string;
  onPress: () => void;
}) {
  return (
    <Tip label={label} side="right">
      <Press
        onPress={onPress}
        scale="button"
        accessibilityLabel={label}
        baseColor={active ? accent : CLEAR}
        hoverColor={active ? accent : whiteAlpha(0.09)}
        style={styles.railBtn}
      >
        {({ hovered }) => (
          <AppIcon name={icon} size={19} color={active ? ink : hovered ? colors.white : colors.secondary} />
        )}
      </Press>
    </Tip>
  );
}

function FloatingRail({ base, accent, ink }: { base: string; accent: string; ink: string }) {
  const t = useT();
  const name = useSettings((s) => s.displayName);
  const homeOn = base === "/" || base === "/index";
  const searchOn = base.startsWith("/search");
  const libOn = base.startsWith("/library") || base.startsWith("/playlist/");
  const likedOn = base === "/list/liked";
  const settingsOn = base.startsWith("/settings");

  return (
    <View style={[styles.railWrap, NO_DRAG]}>
      <View style={styles.railCapsule}>
        {/* Brand mark */}
        <Tip label="Novcept" side="right">
          <Press
            onPress={() => router.navigate("/" as never)}
            scale="button"
            baseColor={CLEAR}
            hoverColor={whiteAlpha(0.08)}
            style={styles.brandBtn}
            accessibilityLabel="Novcept Home"
          >
            <NovceptLogo size={22} color={accent} />
          </Press>
        </Tip>

        <View style={styles.railDivider} />

        {/* Core navigation */}
        <View style={styles.railGroup}>
          <RailBtn icon={homeOn ? "home" : "home-outline"} label={t("tab.home")} active={homeOn} accent={accent} ink={ink} onPress={() => router.navigate("/" as never)} />
          <RailBtn icon="search" label={`${t("tab.search")} (Ctrl+K)`} active={searchOn} accent={accent} ink={ink} onPress={() => router.navigate("/search" as never)} />
          <RailBtn icon={libOn ? "library" : "library-outline"} label={t("tab.library")} active={libOn} accent={accent} ink={ink} onPress={() => router.navigate("/library" as never)} />
        </View>

        <View style={styles.railDivider} />

        {/* Quick library actions (clean icons, no Liner thumbnail wall) */}
        <View style={styles.railGroup}>
          <RailBtn icon={likedOn ? "heart" : "heart-outline"} label={t("lib.likedSongs")} active={likedOn} accent={accent} ink={ink} onPress={() => router.navigate("/list/liked" as never)} />
          <RailBtn icon="add" label="Create playlist" accent={accent} ink={ink} onPress={() => router.push("/create")} />
        </View>

        <View style={{ flex: 1 }} />

        {/* Bottom utilities */}
        <View style={styles.railGroup}>
          <RailBtn icon={settingsOn ? "settings" : "settings-outline"} label={t("menu.settings")} active={settingsOn} accent={accent} ink={ink} onPress={() => router.navigate("/settings" as never)} />
          <Tip label={t("menu.profile")} side="right">
            <Press
              onPress={() => router.navigate("/profile" as never)}
              accessibilityLabel={t("menu.profile")}
              scale="button"
              hoverColor={whiteAlpha(0.16)}
              baseColor={base.startsWith("/profile") ? accent : whiteAlpha(0.08)}
              style={styles.avatar}
            >
              {name.trim() ? (
                <Text style={[styles.avatarLetter, base.startsWith("/profile") && { color: ink }]}>{name.trim()[0]!.toUpperCase()}</Text>
              ) : (
                <AppIcon name="person" size={15} color={base.startsWith("/profile") ? ink : colors.secondary} />
              )}
            </Press>
          </Tip>
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- calm top frameless bar

function useHistoryNav(path: string) {
  const ahead = useRef(0);
  const intent = useRef<"back" | "forward" | null>(null);
  const [, bump] = useState(0);
  useEffect(() => {
    if (intent.current === "back") ahead.current += 1;
    else if (intent.current === "forward") ahead.current = Math.max(0, ahead.current - 1);
    else ahead.current = 0;
    intent.current = null;
    bump((n) => n + 1);
  }, [path]);
  return {
    canBack: router.canGoBack(),
    canForward: ahead.current > 0,
    back: () => {
      intent.current = "back";
      router.back();
    },
    forward: () => {
      intent.current = "forward";
      if (typeof window !== "undefined") window.history.forward();
    },
  };
}

function SearchField({ base }: { base: string }) {
  const t = useT();
  const query = useDeskSearch((s) => s.query);
  const input = useRef<any>(null);
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const go = (text: string) => {
    useDeskSearch.getState().setQuery(text);
    if (!base.startsWith("/search")) router.navigate("/search");
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <View
      style={[
        styles.search,
        NO_DRAG,
        hover && !focus && { backgroundColor: whiteAlpha(0.085), borderColor: whiteAlpha(0.14) },
        focus && { borderColor: whiteAlpha(0.28), backgroundColor: whiteAlpha(0.1) },
      ]}
      {...({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object)}
    >
      <AppIcon name="search" size={16} weight="bold" color={focus || hover ? colors.text : colors.secondary} />
      <TextInput
        ref={input}
        value={query}
        onChangeText={go}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onSubmitEditing={() => go(query)}
        placeholder={t("desk.searchPlaceholder")}
        placeholderTextColor={colors.tertiary}
        autoCorrect={false}
        returnKeyType="search"
        style={styles.searchInput}
      />
      {query ? (
        <Press onPress={() => useDeskSearch.getState().setQuery("")} accessibilityLabel={t("common.clear")} scale="button" hoverColor={whiteAlpha(0.1)} baseColor={CLEAR} style={styles.clear}>
          {({ hovered }) => <AppIcon name="close" size={13} color={hovered ? colors.white : colors.secondary} />}
        </Press>
      ) : (
        <View style={[styles.kbd, focus && { opacity: 0 }]} pointerEvents="none">
          <Text style={styles.kbdText}>Ctrl K</Text>
        </View>
      )}
    </View>
  );
}

function TopBar({ base }: { base: string }) {
  const t = useT();
  const path = usePathname();
  const nav = useHistoryNav(path);

  return (
    <View style={[styles.top, DRAG_REGION, IS_ELECTRON && { paddingRight: 148 }]}>
      <View style={[styles.topLeft, NO_DRAG]}>
        <IconBtn name="chevron-back" label={t("common.back")} size={30} glyph={15} onPress={nav.back} disabled={!nav.canBack} tip="bottom" idleColor={colors.white} />
        <IconBtn name="chevron-forward" label={t("common.forward")} size={30} glyph={15} onPress={nav.forward} disabled={!nav.canForward} tip="bottom" idleColor={colors.white} />
      </View>

      <View style={styles.topCenter} pointerEvents="box-none">
        <SearchField base={base} />
      </View>

      <View style={styles.topRight} />
    </View>
  );
}

// ---------------------------------------------------------------- right panel

type QueueTrack = NonNullable<ReturnType<typeof usePlayer.getState>["queue"][number]>;

function LyricsCard({ track, tint }: { track: QueueTrack; tint: string }) {
  const t = useT();
  const { lyrics, loading } = useLyrics(track);
  const position = usePlayer((s) => s.position);
  let lines: string[] = [];
  let current = 0;
  if (lyrics?.synced?.length) {
    const i = Math.max(0, activeLine(lyrics.synced, position * 1000));
    lines = lyrics.synced.slice(i, i + 6).map((l) => l.text).filter((tx) => tx.trim()).slice(0, 4);
  } else if (lyrics?.plain) {
    lines = lyrics.plain.split("\n").filter((tx) => tx.trim()).slice(0, 5);
    current = -1;
  }
  return (
    <Press onPress={() => router.push("/player")} scale="row" hoverColor={whiteAlpha(0.06)} baseColor={CLEAR} style={[styles.card, { backgroundColor: tint }]}>
      <Text style={styles.cardLabel}>{t("common.lyrics")}</Text>
      {lines.length ? (
        lines.map((text, i) => (
          <Text key={i} style={[type.headline, styles.lyric, i === current ? { color: colors.white } : { color: whiteAlpha(0.52) }]} numberOfLines={2}>
            {text}
          </Text>
        ))
      ) : (
        <Text style={[type.subhead, { color: whiteAlpha(0.6) }]}>{loading ? t("common.loading") : lyrics?.instrumental ? t("common.instrumental") : t("lyrics.none")}</Text>
      )}
    </Press>
  );
}

function NextCard() {
  const tt = useT();
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const next = queue.slice(index + 1, index + 6);
  if (!next.length) return null;
  return (
    <View style={[styles.card, { backgroundColor: whiteAlpha(0.045), paddingBottom: 8 }]}>
      <Text style={styles.cardLabel}>{tt("player.upNext")}</Text>
      {next.map((t, i) => (
        <Press
          key={`${t.id}-${i}`}
          onPress={() => void usePlayer.getState().jumpTo(usePlayer.getState().index + 1 + i)}
          scale="row"
          hoverColor={whiteAlpha(0.07)}
          baseColor={CLEAR}
          style={styles.nextRow}
        >
          <Artwork uri={t.artwork} size={40} style={{ borderRadius: radius.sm }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={type.bodyStrong} numberOfLines={1}>
              {t.title}
            </Text>
            <Text style={[type.caption, { color: colors.secondary }]} numberOfLines={1}>
              {t.artists.map((a) => a.name).join(", ")}
            </Text>
          </View>
        </Press>
      ))}
    </View>
  );
}

function NowPlayingPanel({ track }: { track: QueueTrack }) {
  const t = useT();
  const color = useCoverColor(track.artwork);
  return (
    <View style={[styles.right, { width: RIGHT_W }]}>
      <View style={styles.rightHead}>
        <Text style={[type.headline, { flex: 1 }]} numberOfLines={1}>
          {t("player.nowPlaying")}
        </Text>
        <IconBtn name="close" label={t("common.close")} size={30} glyph={15} onPress={() => usePanels.getState().setRight(false)} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16 }}>
        <Rise key={track.id} rise={0}>
          <Artwork uri={track.artwork} size={RIGHT_W - 32} style={{ borderRadius: radius.lg }} />
        </Rise>
        <View style={styles.rowBetween}>
          <Rise key={`t${track.id}`} rise={0} style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={[type.title, { fontSize: 24, lineHeight: 28 }]} numberOfLines={2}>
              {track.title}
            </Text>
            <ArtistLinks artists={track.artists} style={{ fontSize: 13.5, color: colors.secondary }} />
          </Rise>
          <HeartButton key={track.id} track={track} glyph={21} />
        </View>
        <LyricsCard track={track} tint={shade(color, 0.45, 0.72)} />
        <NextCard />
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------- floating matte player dock

function Toggle({ name, on, onPress, label, accent }: { name: IconName; on: boolean; onPress: () => void; label: string; accent: string }) {
  return (
    <View style={{ alignItems: "center" }}>
      <IconBtn name={name} label={label} onPress={onPress} active={on} size={34} glyph={18} />
      <View style={[styles.dot, on && { backgroundColor: accent }]} />
    </View>
  );
}

function SeekBar({ disabled, accent, rgbCss }: { disabled: boolean; accent: string; rgbCss: string }) {
  const t = useT();
  const position = usePlayer((s) => s.position);
  const length = usePlayer((s) => s.duration);
  const bestParts = usePlayer((s) => s.bestParts);
  const peakWindow = usePlayer((s) => s.peakWindow);
  const [scrub, setScrub] = useState<number | null>(null);
  const max = Math.max(length, 1);

  return (
    <View style={styles.progress}>
      <Text style={[styles.time, { textAlign: "right" }]}>{formatTime(scrub ?? position)}</Text>
      <View style={{ flex: 1, position: "relative", justifyContent: "center" }}>
        {bestParts && peakWindow && length > 0
          ? createElement("div", {
              title: `Best Part: ${formatTime(peakWindow.start)} – ${formatTime(peakWindow.end)}`,
              style: {
                position: "absolute",
                left: `${Math.max(0, Math.min(98, (peakWindow.start / max) * 100))}%`,
                width: `${Math.max(3, Math.min(100, ((peakWindow.end - peakWindow.start) / max) * 100))}%`,
                height: 7,
                borderRadius: 99,
                background: `rgba(${rgbCss}, 0.55)`,
                border: `1px solid ${accent}`,
                pointerEvents: "none",
                zIndex: 2,
              },
            })
          : null}
        <DeskSlider
          label={t("player.position")}
          value={position}
          max={max}
          smooth
          disabled={disabled}
          step={5}
          onScrub={setScrub}
          onCommit={(v) => {
            setScrub(null);
            usePlayer.getState().seek(v);
          }}
        />
      </View>
      <Text style={[styles.time, { textAlign: "left" }]}>{formatTime(length)}</Text>
      {bestParts && peakWindow ? (
        <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 99, backgroundColor: whiteAlpha(0.1), alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 9.5, fontWeight: "700", letterSpacing: 0.6, color: accent }}>BEST</Text>
        </View>
      ) : null}
    </View>
  );
}

function VolumeControl() {
  const t = useT();
  const volume = useVolume((s) => s.volume);
  const muted = useVolume((s) => s.muted);
  const [hover, setHover] = useState(false);
  const [dragging, setDragging] = useState(false);
  const open = hover || dragging;
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(open ? 92 : 0, { duration: duration.base, easing: easing.out });
  }, [open, w]);
  const slot = useAnimatedStyle(() => ({ width: w.value, opacity: w.value / 92 }));
  const level = muted ? 0 : volume;
  const glyph = level === 0 ? "slash" : level < 0.5 ? "low" : "high";
  return (
    <View style={styles.volume} {...({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object)}>
      <IconBtn label={muted ? t("player.unmute") : t("player.mute")} onPress={() => useVolume.getState().toggleMute()} tip="top">
        {(hovered) => <ExtraIcon glyph={glyph} size={19} color={hovered ? colors.white : colors.secondary} />}
      </IconBtn>
      <Animated.View style={[{ overflow: "hidden", marginRight: 4 }, slot]}>
        <View style={{ width: 84, marginLeft: 4 }}>
          <DeskSlider
            label={t("player.volume")}
            value={level}
            max={1}
            step={0.05}
            onActive={setDragging}
            onCommit={(v) => useVolume.getState().setVolume(v)}
            onScrub={(v) => useVolume.getState().setVolume(v)}
          />
        </View>
      </Animated.View>
    </View>
  );
}

function PlayerBar({
  accent,
  ink,
  rgbCss,
  fxOpen,
  eqOpen,
  queueOpen,
  onToggleFx,
  onToggleEq,
  onToggleQueue,
}: {
  accent: string;
  ink: string;
  rgbCss: string;
  fxOpen: boolean;
  eqOpen: boolean;
  queueOpen: boolean;
  onToggleFx: () => void;
  onToggleEq: () => void;
  onToggleQueue: () => void;
}) {
  const t = useT();
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const effects = usePlayer((s) => s.effects);
  const player = usePlayer.getState();
  const idle = !track;
  const fxActive = fxOpen || effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || (!effects.linked && effects.semitones !== 0);
  const eqActive = eqOpen || effects.eqOn;

  return (
    <View style={styles.bar}>
      <View style={styles.barLeft}>
        {track ? (
          <>
            <Tip label={t("player.fullscreen")} side="top">
              <Press onPress={() => router.push("/player")} scale="tile" accessibilityLabel={t("player.fullscreenPlayer")}>
                <Rise key={track.id} rise={0}>
                  <Artwork uri={track.artwork} size={50} style={{ borderRadius: 9 }} />
                </Rise>
              </Press>
            </Tip>
            <Rise key={`m${track.id}`} rise={0} style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
              <Press onPress={() => router.push("/player")} scale={1}>
                {({ hovered }) => (
                  <Text style={[type.bodyStrong, { fontSize: 14 }, hovered && { textDecorationLine: "underline" }]} numberOfLines={1}>
                    {track.title}
                  </Text>
                )}
              </Press>
              <ArtistLinks artists={track.artists} style={{ color: colors.secondary, fontSize: 12.5 }} />
            </Rise>
            <HeartButton key={track.id} track={track} />
          </>
        ) : (
          <View style={styles.emptyArt}>
            <AppIcon name="musical-note" size={20} color={colors.tertiary} />
          </View>
        )}
      </View>

      <View style={[styles.barCenter, idle && { opacity: 0.4 }]} pointerEvents={idle ? "none" : "auto"}>
        <View style={styles.controls}>
          <Toggle name="shuffle" on={shuffle} onPress={() => player.setShuffle(!shuffle)} label={t("common.shuffle")} accent={accent} />
          <IconBtn name="play-skip-back" label={t("common.previous")} onPress={() => void player.previous()} glyph={20} idleColor={colors.white} disabled={idle} />
          <Tip label={playing ? t("common.pause") : t("common.play")}>
            <Press
              onPress={() => player.toggle()}
              haptic="light"
              scale="button"
              accessibilityLabel={playing ? t("common.pause") : t("common.play")}
              hoverColor={accent}
              baseColor={accent}
              style={styles.play}
            >
              {loading && !playing ? <ActivityIndicator size="small" color={ink} /> : <PlayPauseMorph playing={playing} size={18} color={ink} />}
            </Press>
          </Tip>
          <IconBtn name="play-skip-forward" label={t("common.next")} onPress={() => void player.next()} glyph={20} idleColor={colors.white} disabled={idle} />
          <Toggle name={(repeat === "one" ? "repeat-one" : "repeat") as IconName} on={repeat !== "off"} onPress={() => player.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")} label={t("common.repeat")} accent={accent} />
        </View>
        <SeekBar disabled={idle} accent={accent} rgbCss={rgbCss} />
      </View>

      <View style={[styles.barRight, idle && { opacity: 0.4 }]} pointerEvents={idle ? "none" : "auto"}>
        <IconBtn name="color-wand-outline" label="Speed, Pitch & Reverb (E)" active={fxActive} onPress={onToggleFx} size={34} glyph={18} />
        <IconBtn name="options-outline" label="10-Band Equalizer (G)" active={eqActive} onPress={onToggleEq} size={34} glyph={18} />
        <IconBtn name="chatbubble-ellipses-outline" label={t("common.lyrics")} onPress={() => router.push("/player")} size={34} glyph={18} />
        <IconBtn name="list" label="Queue (Q)" active={queueOpen} onPress={onToggleQueue} size={34} glyph={18} />
        <VolumeControl />
        <IconBtn name="expand-outline" label={`${t("player.fullscreen")} (F)`} onPress={() => router.push("/player")} size={34} glyph={17} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- shell

function useVolumeEngine() {
  const volume = useVolume((s) => s.volume);
  const muted = useVolume((s) => s.muted);
  useEffect(() => {
    (EchoAudio as unknown as { setVolume?: (v: number) => void }).setVolume?.(muted ? 0 : volume);
  }, [volume, muted]);
}

export function DesktopShell({ children }: { children: ReactNode }) {
  useWebChrome();
  useVolumeEngine();
  const base = useBasePath();
  const { width } = useWindowDimensions();
  const chrome = base !== "/player";
  const rightOpen = usePanels((s) => s.rightOpen);
  const track = usePlayer((s) => s.queue[s.index]);
  const pageArt = usePageArt((s) => s.uri);
  const wide = width >= RIGHT_MIN_WINDOW;
  const detail = /^\/(playlist|mix|list|collection|category)\//.test(decodeURIComponent(base));
  desktopFlags.onPlayerPage = !chrome;

  const backdropUri = track?.artwork ?? pageArt;
  const coverRgb = useCoverColor(backdropUri);
  const { accent, ink, rgbCss, rgb2Css } = accentFromRgb(coverRgb, track?.id ?? backdropUri);

  // Sync song-colored studio atmosphere to CSS vars so every opaque desktop Stack screen inherits the exact tint
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.style.setProperty("--nv-rgb", rgbCss);
    document.documentElement.style.setProperty("--nv-rgb2", rgb2Css);
  }, [rgbCss, rgb2Css]);

  const [popover, setPopover] = useState<"fx" | "eq" | "queue" | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        usePlayer.getState().toggle();
      } else if (e.key.toLowerCase() === "e") {
        setPopover((p) => (p === "fx" ? null : "fx"));
      } else if (e.key.toLowerCase() === "g") {
        setPopover((p) => (p === "eq" ? null : "eq"));
      } else if (e.key.toLowerCase() === "q" || e.key.toLowerCase() === "l") {
        setPopover((p) => (p === "queue" ? null : "queue"));
      } else if (e.key.toLowerCase() === "f" && usePlayer.getState().current()) {
        router.push("/player");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <View style={styles.shell}>
      {chrome ? <Backdrop uri={backdropUri} rgbCss={rgbCss} rgb2Css={rgb2Css} opacity={0.36} /> : null}
      <View style={styles.outerRow}>
        {chrome ? <FloatingRail base={base} accent={accent} ink={ink} /> : null}
        <View style={styles.rightColumn}>
          {chrome ? <TopBar base={base} /> : null}
          <View style={styles.body}>
            <View style={chrome ? styles.main : styles.mainBare}>
              <View style={{ flex: 1 }}>{children}</View>
            </View>
            {chrome && wide && rightOpen && track ? <NowPlayingPanel track={track} /> : null}
          </View>
        </View>
      </View>
      {chrome ? (
        <PlayerBar
          accent={accent}
          ink={ink}
          rgbCss={rgbCss}
          fxOpen={popover === "fx"}
          eqOpen={popover === "eq"}
          queueOpen={popover === "queue"}
          onToggleFx={() => setPopover((p) => (p === "fx" ? null : "fx"))}
          onToggleEq={() => setPopover((p) => (p === "eq" ? null : "eq"))}
          onToggleQueue={() => setPopover((p) => (p === "queue" ? null : "queue"))}
        />
      ) : null}
      <NovceptFxPopover open={popover === "fx"} onClose={() => setPopover(null)} accent={accent} ink={ink} rgbCss={rgbCss} />
      <NovceptEqPopover open={popover === "eq"} onClose={() => setPopover(null)} accent={accent} ink={ink} rgbCss={rgbCss} />
      <NovceptQueuePopover open={popover === "queue"} onClose={() => setPopover(null)} accent={accent} rgbCss={rgbCss} />
      <DeskContextMenuHost />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: "#09090B", overflow: "hidden" },
  outerRow: { flex: 1, flexDirection: "row", minHeight: 0 },
  rightColumn: { flex: 1, minWidth: 0, minHeight: 0 },
  body: { flex: 1, flexDirection: "row", minHeight: 0, overflow: "hidden" },
  main: { flex: 1, minWidth: 0, overflow: "hidden", backgroundColor: "transparent" },
  mainBare: { flex: 1, minWidth: 0, backgroundColor: colors.black },

  // Floating glass left capsule (Novcept signature: detached from edge, no Liner cover wall)
  railWrap: {
    width: 78,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 10,
    zIndex: 22,
  },
  railCapsule: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.038)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    ...({ backdropFilter: "blur(24px)" } as object),
    alignItems: "center",
    paddingVertical: 12,
    gap: 8,
  },
  brandBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  railDivider: {
    width: 22,
    height: 1,
    backgroundColor: whiteAlpha(0.08),
    marginVertical: 2,
  },
  railGroup: {
    alignItems: "center",
    gap: 6,
  },
  railBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  top: {
    height: TOP_H,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    gap: 12,
    zIndex: 20,
  },
  topLeft: { flexDirection: "row", alignItems: "center", gap: 4, width: 88 },
  topCenter: { flex: 1, alignItems: "center", justifyContent: "center" },
  topRight: { width: 88 },

  search: {
    width: "100%",
    maxWidth: 420,
    height: 36,
    borderRadius: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingLeft: 13,
    paddingRight: 9,
    backgroundColor: whiteAlpha(0.055),
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "500", paddingVertical: 0, height: 34 },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  kbd: {
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 5,
    backgroundColor: whiteAlpha(0.06),
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
    alignItems: "center",
    justifyContent: "center",
  },
  kbdText: { color: colors.tertiary, fontSize: 10.5, fontWeight: "600", letterSpacing: 0.2 },

  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: whiteAlpha(0.14),
  },
  avatarLetter: { color: colors.text, fontSize: 12.5, fontWeight: "700" },

  right: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: whiteAlpha(0.08),
    backgroundColor: PANEL_TINT,
    ...({ backdropFilter: "blur(26px)" } as object),
    overflow: "hidden",
  },
  rightHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 12, height: 50, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", gap: 12 },
  card: { borderRadius: 12, padding: 14, gap: 8 },
  cardLabel: { ...type.bodyStrong, fontSize: 13, marginBottom: 2 },
  lyric: { fontWeight: "700", lineHeight: 22, fontSize: 16 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 6, marginHorizontal: -6, borderRadius: 8 },

  bar: {
    height: BAR_H,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 22,
    gap: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: whiteAlpha(0.08),
    backgroundColor: "rgba(11,11,14,0.84)",
    ...({ backdropFilter: "blur(28px)" } as object),
    zIndex: 25,
  },
  barLeft: { flex: 3, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  barCenter: { flex: 4, maxWidth: 660, minWidth: 320, alignItems: "stretch", gap: 2, paddingBottom: 2 },
  barRight: { flex: 3, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
  emptyArt: { width: 50, height: 50, borderRadius: 9, backgroundColor: whiteAlpha(0.06), alignItems: "center", justifyContent: "center" },
  controls: { direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent", marginTop: -3, marginBottom: -1 },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  progress: { direction: "ltr", flexDirection: "row", alignItems: "center", gap: 10 },
  time: { color: colors.secondary, fontSize: 11, fontWeight: "500", fontVariant: ["tabular-nums"], width: 36 },
  volume: { flexDirection: "row", alignItems: "center" },
});
