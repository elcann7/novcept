import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { router, usePathname } from "expo-router";
import { Text, TextInput } from "../Text";
import { AppIcon, type IconName } from "../icons";
import { Artwork } from "../components";
import { Press } from "../Press";
import { faceFor } from "../fonts";
import { duration, easing } from "../motion";
import { useLyrics } from "../player/LyricsView";
import { LibraryPanel } from "./LibraryPanel";
import { Backdrop } from "./Backdrop";
import { ArtistLinks, CLEAR, DeskSlider, ExtraIcon, HeartButton, IconBtn, PlayPauseMorph, Rise, Tip } from "./deskKit";
import { colors, formatTime, panel, radius, type, whiteAlpha } from "../theme";
import { activeLine } from "../../services/lyrics";
import { EchoAudio } from "../../../modules/echo-audio";
import { NORMAL_EFFECTS, usePlayer } from "../../store/player";
import { useSettings } from "../../store/settings";
import { useT } from "../../i18n";
import {
  BAR_H,
  GAP,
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

// novcept's pc layout: one window. the artwork of what plays (or of the page you are on) glows very
// faintly behind everything; a top bar (history, search), the library rail on the left, the page
// in the middle, the now-playing panel on the right (only while something plays) and one player bar.

/** the library / right panel tint over the backdrop */
const PANEL_TINT = "rgba(14,14,14,0.72)";

function useBasePath() {
  const path = usePathname();
  const last = useRef(path);
  if (!OVERLAY_ROUTES.has(path)) last.current = path;
  return last.current;
}

// global web css: keyboard focus ring only (no box for mouse clicks), thin scrollbars shown on hover, body face
function useWebChrome() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const style = document.createElement("style");
    style.textContent = `
      *:focus { outline: none; }
      *:focus-visible { outline: 2px solid ${whiteAlpha(0.5)}; outline-offset: 2px; border-radius: 6px; }
      input:focus-visible, textarea:focus-visible { outline: none; }
      body, #root { background:${panel.window}; font-family: ${faceFor(undefined, "400")}, system-ui, sans-serif; }
      [style*="onicons" i], [style*="ionicons" i] { font-family: ionicons !important; }
      ::selection { background: ${whiteAlpha(0.28)}; }
      *::-webkit-scrollbar { width: 10px; height: 10px; }
      *::-webkit-scrollbar-track, *::-webkit-scrollbar-corner { background: transparent; }
      *::-webkit-scrollbar-thumb { background: transparent; border-radius: 5px; }
      *:hover::-webkit-scrollbar-thumb { background: ${whiteAlpha(0.18)}; }
      *::-webkit-scrollbar-thumb:hover { background: ${whiteAlpha(0.3)}; }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
}

// ---------------------------------------------------------------- top bar

/** back / forward: the router knows how to go back; forward is counted from our own back presses */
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

  // Ctrl+K (Cmd+K on a mac) from anywhere focuses the field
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
      style={[styles.search, hover && !focus && { backgroundColor: panel.elevated }, focus && { borderColor: whiteAlpha(0.3), backgroundColor: panel.elevated }]}
      {...({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object)}
    >
      <AppIcon name="search" size={20} weight="bold" color={focus || hover ? colors.text : colors.secondary} />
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
          {({ hovered }) => <AppIcon name="close" size={14} color={hovered ? colors.white : colors.secondary} />}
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
  const name = useSettings((s) => s.displayName);
  const settingsOn = base.startsWith("/settings");
  return (
    <View style={styles.top}>
      <View style={styles.topSide}>
        <IconBtn name="chevron-back" label={t("common.back")} size={32} glyph={16} onPress={nav.back} disabled={!nav.canBack} tip="bottom" idleColor={colors.white} />
        <IconBtn name="chevron-forward" label={t("common.forward")} size={32} glyph={16} onPress={nav.forward} disabled={!nav.canForward} tip="bottom" idleColor={colors.white} />
      </View>
      <View style={styles.topCenter} pointerEvents="box-none">
        <View style={styles.searchWrap}>
          <SearchField base={base} />
        </View>
      </View>
      <View style={[styles.topSide, { justifyContent: "flex-end", gap: 8, marginLeft: "auto" }]}>
        <IconBtn name={settingsOn ? "settings" : "settings-outline"} label={t("menu.settings")} active={settingsOn} onPress={() => router.navigate("/settings" as never)} tip="bottom" />
        <Tip label={t("menu.profile")} side="bottom">
          <Press
            onPress={() => router.push("/menu")}
            accessibilityLabel={t("menu.profile")}
            scale="button"
            hoverColor={panel.elevatedHover}
            baseColor={panel.elevated}
            style={styles.avatar}
          >
            {name.trim() ? (
              <Text style={styles.avatarLetter}>{name.trim()[0]!.toUpperCase()}</Text>
            ) : (
              <AppIcon name="person" size={16} color={colors.secondary} />
            )}
          </Press>
        </Tip>
      </View>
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
    lines = lyrics.synced.slice(i, i + 6).map((l) => l.text).filter((t) => t.trim()).slice(0, 3);
  } else if (lyrics?.plain) {
    lines = lyrics.plain.split("\n").filter((t) => t.trim()).slice(0, 4);
    current = -1;
  }
  return (
    <Press onPress={() => router.push("/player")} scale="row" hoverColor={whiteAlpha(0.06)} baseColor={CLEAR} style={[styles.card, { backgroundColor: tint }]}>
      <Text style={styles.cardLabel}>{t("common.lyrics")}</Text>
      {lines.length ? (
        lines.map((text, i) => (
          <Text key={i} style={[type.headline, styles.lyric, i === current ? { color: colors.white } : { color: whiteAlpha(0.55) }]} numberOfLines={2}>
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
  const next = queue.slice(index + 1, index + 4);
  if (!next.length) return null;
  return (
    <View style={[styles.card, { backgroundColor: whiteAlpha(0.05), paddingBottom: 8 }]}>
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
        <IconBtn name="close" label={t("common.close")} size={32} glyph={16} onPress={() => usePanels.getState().setRight(false)} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 18 }}>
        <Rise key={track.id} rise={0}>
          <Artwork uri={track.artwork} size={RIGHT_W - 32} style={{ borderRadius: radius.md }} />
        </Rise>
        <View style={styles.rowBetween}>
          <Rise key={`t${track.id}`} rise={0} style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={[type.title, { fontSize: 30, lineHeight: 32 }]} numberOfLines={2}>
              {track.title}
            </Text>
            <ArtistLinks artists={track.artists} style={{ fontSize: 14, color: colors.secondary }} />
          </Rise>
          <HeartButton key={track.id} track={track} glyph={22} />
        </View>
        <LyricsCard track={track} tint={shade(color, 0.5)} />
        <NextCard />
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------- player bar

function Toggle({ name, on, onPress, label }: { name: IconName; on: boolean; onPress: () => void; label: string }) {
  return (
    <View style={{ alignItems: "center" }}>
      <IconBtn name={name} label={label} onPress={onPress} active={on} size={36} glyph={19} />
      <View style={[styles.dot, on && { backgroundColor: colors.white }]} />
    </View>
  );
}

function SeekBar({ disabled }: { disabled: boolean }) {
  const t = useT();
  const position = usePlayer((s) => s.position);
  const length = usePlayer((s) => s.duration);
  const [scrub, setScrub] = useState<number | null>(null);
  return (
    <View style={styles.progress}>
      <Text style={[styles.time, { textAlign: "right" }]}>{formatTime(scrub ?? position)}</Text>
      <View style={{ flex: 1 }}>
        <DeskSlider
          label={t("player.position")}
          value={position}
          max={Math.max(length, 1)}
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
    w.value = withTiming(open ? 96 : 0, { duration: duration.base, easing: easing.out });
  }, [open, w]);
  const slot = useAnimatedStyle(() => ({ width: w.value, opacity: w.value / 96 }));
  const level = muted ? 0 : volume;
  const glyph = level === 0 ? "slash" : level < 0.5 ? "low" : "high";
  return (
    <View style={styles.volume} {...({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object)}>
      <IconBtn label={muted ? t("player.unmute") : t("player.mute")} onPress={() => useVolume.getState().toggleMute()} tip="top">
        {(hovered) => <ExtraIcon glyph={glyph} size={20} color={hovered ? colors.white : colors.secondary} />}
      </IconBtn>
      <Animated.View style={[{ overflow: "hidden", marginRight: 4 }, slot]}>
        <View style={{ width: 88, marginLeft: 4 }}>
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

function PlayerBar({ showPanelToggle }: { showPanelToggle: boolean }) {
  const t = useT();
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const effects = usePlayer((s) => s.effects);
  const rightOpen = usePanels((s) => s.rightOpen);
  const player = usePlayer.getState();
  const idle = !track;
  const effectsOn = effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || effects.eqOn || (!effects.linked && effects.semitones !== 0);

  return (
    <View style={styles.bar}>
      <View style={styles.barLeft}>
        {track ? (
          <>
            <Tip label={t("player.fullscreen")} side="top">
              <Press onPress={() => router.push("/player")} scale="tile" accessibilityLabel={t("player.fullscreenPlayer")}>
                <Rise key={track.id} rise={0}>
                  <Artwork uri={track.artwork} size={56} style={{ borderRadius: radius.sm }} />
                </Rise>
              </Press>
            </Tip>
            <Rise key={`m${track.id}`} rise={0} style={{ flexShrink: 1, minWidth: 0, gap: 2 }}>
              <Press onPress={() => router.push("/player")} scale={1}>
                {({ hovered }) => (
                  <Text style={[type.bodyStrong, hovered && { textDecorationLine: "underline" }]} numberOfLines={1}>
                    {track.title}
                  </Text>
                )}
              </Press>
              <ArtistLinks artists={track.artists} style={{ color: colors.secondary }} />
            </Rise>
            <HeartButton key={track.id} track={track} />
          </>
        ) : (
          <View style={styles.emptyArt}>
            <AppIcon name="musical-note" size={22} color={colors.tertiary} />
          </View>
        )}
      </View>

      <View style={[styles.barCenter, idle && { opacity: 0.4 }]} pointerEvents={idle ? "none" : "auto"}>
        <View style={styles.controls}>
          <Toggle name="shuffle" on={shuffle} onPress={() => player.setShuffle(!shuffle)} label={t("common.shuffle")} />
          <IconBtn name="play-skip-back" label={t("common.previous")} onPress={() => void player.previous()} glyph={22} idleColor={colors.white} disabled={idle} />
          <Tip label={playing ? t("common.pause") : t("common.play")}>
            <Press
              onPress={() => player.toggle()}
              haptic="light"
              scale="button"
              accessibilityLabel={playing ? t("common.pause") : t("common.play")}
              hoverColor="#E8E8E8"
              baseColor={colors.white}
              style={styles.play}
            >
              {loading && !playing ? <ActivityIndicator size="small" color={colors.onAccent} /> : <PlayPauseMorph playing={playing} size={20} />}
            </Press>
          </Tip>
          <IconBtn name="play-skip-forward" label={t("common.next")} onPress={() => void player.next()} glyph={22} idleColor={colors.white} disabled={idle} />
          <Toggle name={(repeat === "one" ? "repeat-one" : "repeat") as IconName} on={repeat !== "off"} onPress={() => player.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")} label={t("common.repeat")} />
        </View>
        <SeekBar disabled={idle} />
      </View>

      <View style={[styles.barRight, idle && { opacity: 0.4 }]} pointerEvents={idle ? "none" : "auto"}>
        <IconBtn name="chatbubble-ellipses-outline" label={t("common.lyrics")} onPress={() => router.push("/player")} />
        {showPanelToggle ? <IconBtn name="list" label={t("player.nowPlayingPanel")} active={rightOpen} onPress={() => usePanels.getState().toggleRight()} /> : null}
        <IconBtn name="options-outline" label={t("effects.title")} active={effectsOn} onPress={() => router.push("/effects")} />
        <VolumeControl />
        <IconBtn name="expand-outline" label={t("player.fullscreen")} onPress={() => router.push("/player")} />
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
  return (
    <View style={styles.shell}>
      {chrome ? <Backdrop uri={backdropUri} opacity={0.24} /> : null}
      {chrome ? <TopBar base={base} /> : null}
      <View style={[styles.body, chrome && { paddingHorizontal: GAP, gap: GAP }]}>
        {chrome ? <LibraryPanel base={base} /> : null}
        <View style={chrome ? styles.main : styles.mainBare}>
          {chrome && detail ? <Backdrop uri={pageArt} opacity={0.34} blur={50} fadeOut height={380} /> : null}
          <View style={{ flex: 1 }}>{children}</View>
        </View>
        {chrome && wide && rightOpen && track ? <NowPlayingPanel track={track} /> : null}
      </View>
      {chrome ? <PlayerBar showPanelToggle={wide && Boolean(track)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: panel.window, overflow: "hidden" },
  body: { flex: 1, flexDirection: "row", minHeight: 0 },
  main: { flex: 1, minWidth: 0, borderRadius: radius.md, overflow: "hidden", backgroundColor: panel.bg },
  mainBare: { flex: 1, minWidth: 0, backgroundColor: colors.black },

  top: { height: TOP_H, flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  topSide: { width: 200, flexDirection: "row", gap: 8, alignItems: "center", zIndex: 2 },
  topCenter: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  searchWrap: { width: "42%", minWidth: 340, maxWidth: 560 },
  search: {
    height: 44,
    borderRadius: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 16,
    paddingRight: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "transparent",
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "500", paddingVertical: 0, height: 40 },
  clear: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  kbd: { height: 22, paddingHorizontal: 7, borderRadius: 6, borderWidth: 1, borderColor: whiteAlpha(0.14), alignItems: "center", justifyContent: "center" },
  kbdText: { color: colors.tertiary, fontSize: 11, fontWeight: "600", letterSpacing: 0.3 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  avatarLetter: { color: colors.text, fontSize: 13, fontWeight: "700" },

  right: { borderRadius: radius.md, backgroundColor: PANEL_TINT, overflow: "hidden" },
  rightHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 12, height: 56, gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", gap: 12 },
  card: { borderRadius: radius.md, padding: 16, gap: 8 },
  cardLabel: { ...type.bodyStrong, marginBottom: 4 },
  lyric: { fontWeight: "700", lineHeight: 22 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 6, marginHorizontal: -6, borderRadius: radius.sm + 2 },

  bar: { height: BAR_H, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, gap: 16, zIndex: 5 },
  barLeft: { flex: 3, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  barCenter: { flex: 4, maxWidth: 720, minWidth: 340, alignItems: "stretch", gap: 0 },
  barRight: { flex: 3, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 2 },
  emptyArt: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
  controls: { direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent", marginTop: -3, marginBottom: -1 },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  progress: { direction: "ltr", flexDirection: "row", alignItems: "center", gap: 10, marginTop: -2 },
  time: { color: colors.secondary, fontSize: 11, fontWeight: "500", fontVariant: ["tabular-nums"], width: 36 },
  volume: { flexDirection: "row", alignItems: "center" },
});
