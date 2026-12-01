import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text, TextInput } from "../Text";
import { LinearGradient } from "expo-linear-gradient";
import { router, usePathname } from "expo-router";
import { Artwork, Icon, type IconName } from "../components";
import { Slider } from "../Slider";
import { useLyrics } from "../player/LyricsView";
import { LibraryPanel } from "./LibraryPanel";
import { colors, formatTime, panel, whiteAlpha, fontSize } from "../theme";
import { activeLine } from "../../services/lyrics";
import { artistLine } from "../../services/types";
import { NORMAL_EFFECTS, usePlayer } from "../../store/player";
import { useLibrary } from "../../store/library";
import { useSettings } from "../../store/settings";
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
} from "./desktop";

// echo's pc layout: a panelled app window. a top bar (history, home, search), the library
// on the left, the page in the middle with a tint taken from its cover, the now-playing
// panel on the right, and one player bar along the bottom. the window colour shows in the gaps.

function useBasePath() {
  const path = usePathname();
  const last = useRef(path);
  if (!OVERLAY_ROUTES.has(path)) last.current = path;
  return last.current;
}

// global web css: no focus box, thin dark scrollbars shown on hover, the windows ui font
function useWebChrome() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const style = document.createElement("style");
    style.textContent = `
      *:focus, *:focus-visible { outline: none !important; }
      body, #root { background:${panel.window}; }
      div, span, input, textarea { font-family: "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif; }
      [style*="onicons" i], [style*="ionicons" i] { font-family: ionicons !important; }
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

function Hoverable({
  onPress,
  style,
  hoverStyle,
  label,
  children,
  disabled,
}: {
  onPress?: () => void;
  style?: any;
  hoverStyle?: any;
  label?: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[style, hover && !disabled && hoverStyle]}
    >
      {children}
    </Pressable>
  );
}

function CircleButton({ name, onPress, label, disabled, size = 32 }: { name: IconName; onPress: () => void; label: string; disabled?: boolean; size?: number }) {
  return (
    <Hoverable
      onPress={onPress}
      label={label}
      disabled={disabled}
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, opacity: disabled ? 0.35 : 1 }]}
      hoverStyle={{ backgroundColor: panel.hover }}
    >
      <Icon name={name} size={size * 0.56} color={colors.text} />
    </Hoverable>
  );
}

// ---------------------------------------------------------------- top bar

function SearchPill({ base }: { base: string }) {
  const query = useDeskSearch((s) => s.query);
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState(false);
  const go = (text: string) => {
    useDeskSearch.getState().setQuery(text);
    if (!base.startsWith("/search")) router.navigate("/search");
  };
  return (
    <Pressable
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.pill, hover && { backgroundColor: panel.elevatedHover }, focus && { borderColor: colors.white }]}
    >
      <Icon name="search" size={20} color={focus ? colors.text : colors.secondary} />
      <TextInput
        value={query}
        onChangeText={go}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onSubmitEditing={() => go(query)}
        placeholder="Nə dinləmək istəyirsən?"
        placeholderTextColor={colors.secondary}
        autoCorrect={false}
        returnKeyType="search"
        style={styles.pillInput}
      />
      {query ? (
        <Pressable hitSlop={8} onPress={() => useDeskSearch.getState().setQuery("")} accessibilityLabel="Təmizlə">
          <Icon name="close" size={18} color={colors.secondary} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

function TopBar({ base }: { base: string }) {
  const name = useSettings((s) => s.displayName);
  const settingsOn = base.startsWith("/settings");
  const homeOn = base === "/" || base === "/index";
  return (
    <View style={styles.top}>
      <View style={styles.topLeft}>
        <CircleButton name="chevron-back" label="Geri" onPress={() => (router.canGoBack() ? router.back() : undefined)} />
        <CircleButton
          name="chevron-forward"
          label="İrəli"
          onPress={() => {
            if (typeof window !== "undefined") window.history.forward();
          }}
        />
      </View>
      <View style={styles.topCenter} pointerEvents="box-none">
        <View style={styles.centerRow} pointerEvents="box-none">
          <Hoverable
            label="Əsas"
            onPress={() => {
              useDeskSearch.getState().setQuery("");
              router.navigate("/");
            }}
            style={styles.home}
            hoverStyle={{ backgroundColor: panel.elevatedHover }}
          >
            <Icon name={homeOn ? "home" : "home-outline"} size={24} color={colors.text} />
          </Hoverable>
          <SearchPill base={base} />
        </View>
      </View>
      <View style={styles.topRight}>
        <CircleButton name={settingsOn ? "settings" : "settings-outline"} label="Ayarlar" onPress={() => router.navigate("/settings" as never)} />
        <Hoverable label="Profil" onPress={() => router.push("/menu")} style={styles.avatar} hoverStyle={{ backgroundColor: panel.elevatedHover }}>
          {name.trim() ? (
            <Text style={styles.avatarLetter}>{name.trim()[0]!.toUpperCase()}</Text>
          ) : (
            <Icon name="person" size={16} color={colors.tertiary} />
          )}
        </Hoverable>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- right panel

function LyricsCard({ track, tint }: { track: NonNullable<ReturnType<typeof usePlayer.getState>["queue"][number]>; tint: string }) {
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
    <Pressable onPress={() => router.push("/player")} style={[styles.card, { backgroundColor: tint }]}>
      <Text style={styles.cardLabel}>Sözlər</Text>
      {lines.length ? (
        lines.map((text, i) => (
          <Text key={i} style={[styles.lyric, i === current ? { color: colors.white } : { color: whiteAlpha(0.55) }]} numberOfLines={2}>
            {text}
          </Text>
        ))
      ) : (
        <Text style={[styles.lyric, { color: whiteAlpha(0.55) }]}>
          {loading ? "Yüklənir…" : lyrics?.instrumental ? "Instrumental" : "Sözlər tapılmadı"}
        </Text>
      )}
    </Pressable>
  );
}

function NextCard() {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const next = queue.slice(index + 1, index + 4);
  if (!next.length) return null;
  return (
    <View style={[styles.card, { backgroundColor: panel.hover }]}>
      <Text style={styles.cardLabel}>Növbəti</Text>
      {next.map((t, i) => (
        <Hoverable
          key={`${t.id}-${i}`}
          onPress={() => void usePlayer.getState().jumpTo(usePlayer.getState().index + 1 + i)}
          style={styles.nextRow}
          hoverStyle={{ backgroundColor: whiteAlpha(0.06) }}
        >
          <Artwork uri={t.artwork} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.nextTitle} numberOfLines={1}>
              {t.title}
            </Text>
            <Text style={styles.nextArtist} numberOfLines={1}>
              {artistLine(t.artists)}
            </Text>
          </View>
        </Hoverable>
      ))}
    </View>
  );
}

function NowPlayingPanel() {
  const track = usePlayer((s) => s.queue[s.index]);
  const liked = useLibrary((s) => (track ? s.liked.some((t) => t.id === track.id) : false));
  const color = useCoverColor(track?.artwork);
  return (
    <View style={[styles.right, { width: RIGHT_W }]}>
      <View style={styles.rightHead}>
        <Text style={styles.rightTitle} numberOfLines={1}>
          {track ? track.title : "İndi çalır"}
        </Text>
        <CircleButton name="close" size={28} label="Bağla" onPress={() => usePanels.getState().setRight(false)} />
      </View>
      {track ? (
        <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 16 }}>
          <Artwork uri={track.artwork} size={RIGHT_W - 32} style={{ borderRadius: 8 }} />
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.bigTitle} numberOfLines={2}>
                {track.title}
              </Text>
              <Text style={styles.bigArtist} numberOfLines={1}>
                {artistLine(track.artists)}
              </Text>
            </View>
            <Pressable onPress={() => useLibrary.getState().toggleLike(track)} accessibilityLabel="Bəyən">
              <Icon name={liked ? "heart" : "heart-outline"} size={24} color={liked ? colors.accent : colors.secondary} />
            </Pressable>
          </View>
          <LyricsCard track={track} tint={shade(color, 0.5)} />
          <NextCard />
        </ScrollView>
      ) : (
        <View style={styles.rightEmpty}>
          <Icon name="musical-notes-outline" size={36} color={colors.tertiary} />
          <Text style={styles.nextArtist}>Mahnı seç, burada görünəcək</Text>
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- player bar

function Toggle({ name, on, onPress, label, badge }: { name: IconName; on?: boolean; onPress: () => void; label: string; badge?: string }) {
  return (
    <Hoverable onPress={onPress} label={label} style={styles.toggle}>
      <Icon name={name} size={20} color={on ? colors.accent : colors.secondary} />
      {badge ? <Text style={styles.toggleBadge}>{badge}</Text> : null}
      <View style={[styles.dot, on && { backgroundColor: colors.accent }]} />
    </Hoverable>
  );
}

function BarIcon({ name, on, onPress, label }: { name: IconName; on?: boolean; onPress: () => void; label: string }) {
  return (
    <Hoverable onPress={onPress} label={label} style={styles.barIcon}>
      <Icon name={name} size={20} color={on ? colors.accent : colors.secondary} />
    </Hoverable>
  );
}

function Progress() {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [scrub, setScrub] = useState<number | null>(null);
  return (
    <View style={styles.progress}>
      <Text style={styles.time}>{formatTime(scrub ?? position)}</Text>
      <View style={{ flex: 1 }}>
        <Slider
          value={position}
          max={Math.max(duration, 1)}
          height={4}
          color={colors.white}
          hoverColor={colors.accent}
          track={whiteAlpha(0.18)}
          onChange={setScrub}
          onCommit={(value) => {
            setScrub(null);
            usePlayer.getState().seek(value);
          }}
        />
      </View>
      <Text style={styles.time}>{formatTime(duration)}</Text>
    </View>
  );
}

function PlayerBar({ base, showPanelToggle }: { base: string; showPanelToggle: boolean }) {
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const effects = usePlayer((s) => s.effects);
  const rightOpen = usePanels((s) => s.rightOpen);
  const liked = useLibrary((s) => (track ? s.liked.some((t) => t.id === track.id) : false));
  const player = usePlayer.getState();
  const effectsOn =
    effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || effects.eqOn || (!effects.linked && effects.semitones !== 0);
  void base;

  return (
    <View style={styles.bar}>
      <View style={styles.barLeft}>
        {track ? (
          <>
            <Pressable onPress={() => router.push("/player")}>
              <Artwork uri={track.artwork} size={56} style={{ borderRadius: 4 }} />
            </Pressable>
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {artistLine(track.artists)}
              </Text>
            </View>
            <Pressable onPress={() => useLibrary.getState().toggleLike(track)} accessibilityLabel="Bəyən" style={{ padding: 6 }}>
              <Icon name={liked ? "heart" : "heart-outline"} size={19} color={liked ? colors.accent : colors.secondary} />
            </Pressable>
          </>
        ) : (
          <Text style={styles.artist}>Mahnı seç, burada çalacaq</Text>
        )}
      </View>

      <View style={[styles.barCenter, !track && { opacity: 0.4 }]} pointerEvents={track ? "auto" : "none"}>
        <View style={styles.controls}>
          <Toggle name="shuffle" on={shuffle} onPress={() => player.setShuffle(!shuffle)} label="Qarışdır" />
          <Hoverable onPress={() => void player.previous()} label="Əvvəlki" style={styles.skip}>
            <Icon name="play-back" size={20} color={colors.text} />
          </Hoverable>
          <Hoverable
            onPress={() => player.toggle()}
            label={playing ? "Pause" : "Play"}
            style={styles.play}
            hoverStyle={{ transform: [{ scale: 1.06 }] }}
          >
            <Icon name={loading ? "ellipsis-horizontal" : playing ? "pause" : "play"} size={20} color={colors.onAccent} />
          </Hoverable>
          <Hoverable onPress={() => void player.next()} label="Növbəti" style={styles.skip}>
            <Icon name="play-forward" size={20} color={colors.text} />
          </Hoverable>
          <Toggle
            name="repeat"
            badge={repeat === "one" ? "1" : undefined}
            on={repeat !== "off"}
            onPress={() => player.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")}
            label="Təkrar"
          />
        </View>
        <Progress />
      </View>

      <View style={styles.barRight}>
        <BarIcon name="chatbubble-ellipses-outline" label="Sözlər" onPress={() => router.push("/player")} />
        {showPanelToggle ? <BarIcon name="list" on={rightOpen} label="İndi çalır" onPress={() => usePanels.getState().toggleRight()} /> : null}
        <BarIcon name="options-outline" on={effectsOn} label="Effektlər" onPress={() => router.push("/effects")} />
        <BarIcon name="expand-outline" label="Open player" onPress={() => router.push("/player")} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- shell

function PageTint({ base }: { base: string }) {
  const pageArt = usePageArt((s) => s.uri);
  const nowArt = usePlayer((s) => s.queue[s.index]?.artwork);
  const home = base === "/" || base === "/index";
  const detail = /^\/(playlist|mix|list|collection|category)\//.test(decodeURIComponent(base));
  const uri = detail ? pageArt : home ? nowArt : undefined;
  const color = useCoverColor(uri);
  if (!uri || !color) return null;
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[shade(color, 0.42), shade(color, 0.42, 0)]}
      style={styles.tint}
    />
  );
}

export function DesktopShell({ children }: { children: ReactNode }) {
  useWebChrome();
  const base = useBasePath();
  const { width } = useWindowDimensions();
  const chrome = base !== "/player";
  const rightOpen = usePanels((s) => s.rightOpen);
  const wide = width >= RIGHT_MIN_WINDOW;
  desktopFlags.onPlayerPage = !chrome;
  return (
    <View style={styles.shell}>
      {chrome ? <TopBar base={base} /> : null}
      <View style={[styles.body, chrome && { paddingHorizontal: GAP, gap: GAP }]}>
        {chrome ? <LibraryPanel base={base} /> : null}
        <View style={chrome ? styles.main : styles.mainBare}>
          {chrome ? <PageTint base={base} /> : null}
          <View style={{ flex: 1 }}>{children}</View>
        </View>
        {chrome && wide && rightOpen ? <NowPlayingPanel /> : null}
      </View>
      {chrome ? <PlayerBar base={base} showPanelToggle={wide} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: panel.window },
  body: { flex: 1, flexDirection: "row", minHeight: 0 },
  main: { flex: 1, minWidth: 0, borderRadius: 8, overflow: "hidden", backgroundColor: panel.bg },
  mainBare: { flex: 1, minWidth: 0, backgroundColor: colors.black },
  tint: { position: "absolute", left: 0, right: 0, top: 0, height: 320 },

  top: { height: TOP_H, flexDirection: "row", alignItems: "center", paddingHorizontal: 12 },
  topLeft: { flexDirection: "row", gap: 8, alignItems: "center", zIndex: 2 },
  topRight: { flexDirection: "row", gap: 10, alignItems: "center", marginLeft: "auto", zIndex: 2 },
  topCenter: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  centerRow: { flexDirection: "row", alignItems: "center", gap: 8, width: "42%", minWidth: 360, maxWidth: 560 },
  circle: { backgroundColor: panel.bg, alignItems: "center", justifyContent: "center" },
  home: { width: 48, height: 48, borderRadius: 24, backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
  pill: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    backgroundColor: panel.elevated,
    borderWidth: 1,
    borderColor: "transparent",
  },
  pillInput: { flex: 1, color: colors.text, fontSize: fontSize.body, fontWeight: "500", paddingVertical: 0, height: 40 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
  avatarLetter: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "700" },

  right: { borderRadius: 8, backgroundColor: panel.bg, overflow: "hidden" },
  rightHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, height: 56, gap: 8 },
  rightTitle: { flex: 1, color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  rightEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", gap: 12 },
  bigTitle: { color: colors.text, fontSize: fontSize.title, fontWeight: "700", letterSpacing: -0.4 },
  bigArtist: { color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "500", marginTop: 4 },
  card: { borderRadius: 8, padding: 16, gap: 8 },
  cardLabel: { color: colors.text, fontSize: fontSize.body, fontWeight: "700", marginBottom: 4 },
  lyric: { fontSize: fontSize.md, fontWeight: "700", lineHeight: 21, letterSpacing: -0.2 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 4, marginHorizontal: -4, borderRadius: 6 },
  nextTitle: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
  nextArtist: { color: colors.secondary, fontSize: fontSize.small },

  bar: { height: BAR_H, flexDirection: "row", alignItems: "center", paddingHorizontal: 12, gap: 16, zIndex: 5 },
  barLeft: { flex: 3, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  barCenter: { flex: 4, maxWidth: 720, minWidth: 320, alignItems: "stretch", gap: 2 },
  barRight: { flex: 3, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 2 },
  title: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
  artist: { color: colors.secondary, fontSize: fontSize.caption, marginTop: 2 },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16 },
  toggle: { alignItems: "center", gap: 3, paddingTop: 4, width: 28 },
  toggleBadge: { position: "absolute", top: 8, right: 4, color: colors.accent, fontSize: fontSize.nano, fontWeight: "700" },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: "transparent" },
  skip: { padding: 6 },
  play: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  progress: { flexDirection: "row", alignItems: "center", gap: 8 },
  time: { color: colors.secondary, fontSize: fontSize.micro, fontVariant: ["tabular-nums"], width: 36, textAlign: "center" },
  barIcon: { padding: 8 },
});
