import { useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../src/ui/Text";
import { AmbientBackground } from "../src/ui/AmbientBackground";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Artwork, IconButton } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { HeartButton, PlayPauseIcon } from "../src/ui/feedback";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Slider } from "../src/ui/Slider";
import { useSheetDragLock } from "../src/ui/dragLock";
import { LyricsView } from "../src/ui/player/LyricsView";
import { openTrackMenu } from "../src/ui/TrackMenu";
import { colors, formatTime, space, whiteAlpha, blackAlpha, type } from "../src/ui/theme";
import type { Track } from "../src/services/types";
import { artistLine } from "../src/services/types";
import { useSquareArt } from "../src/services/squareArt";
import { usePlayer, NORMAL_EFFECTS } from "../src/store/player";
import { useLibrary } from "../src/store/library";
import { useDesktop } from "../src/ui/desktop/desktop";
import { useT } from "../src/i18n";

type View_ = "art" | "lyrics" | "queue";

function Controls({ big }: { big?: boolean }) {
  const t = useT();
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const repeat = usePlayer((s) => s.repeat);
  const shuffle = usePlayer((s) => s.shuffle);
  const player = usePlayer.getState();
  return (
    <View style={styles.controls}>
      <IconButton
        name="shuffle"
        size={24}
        color={shuffle ? colors.accent : whiteAlpha(0.75)}
        weight={shuffle ? "bold" : undefined}
        haptic="select"
        onPress={() => player.setShuffle(!shuffle)}
        label={t("common.shuffle")}
      />
      <IconButton name="play-skip-back" size={32} haptic="select" onPress={() => void player.previous()} label={t("common.previous")} />
      <Press
        scale="button"
        haptic="light"
        onPress={() => player.toggle()}
        baseColor={colors.text}
        hoverColor="#E6E6E6"
        style={[styles.playButton, big && styles.playBig]}
        accessibilityLabel={playing ? t("common.pause") : t("common.play")}
      >
        <PlayPauseIcon playing={playing} loading={loading} size={big ? 34 : 30} color={colors.bg} />
      </Press>
      <IconButton name="play-skip-forward" size={32} haptic="select" onPress={() => void player.next()} label={t("common.next")} />
      <IconButton
        name="repeat"
        size={24}
        color={repeat === "off" ? whiteAlpha(0.75) : colors.accent}
        weight={repeat === "off" ? undefined : "bold"}
        haptic="select"
        onPress={() => player.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")}
        label={t("common.repeat")}
      />
      {repeat === "one" ? <Text style={styles.repeatOne}>1</Text> : null}
    </View>
  );
}

function Timeline() {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [scrub, setScrub] = useState<number | null>(null);
  const shown = scrub ?? position;
  return (
    <View>
      <Slider
        dragKnob
        value={position}
        max={Math.max(duration, 1)}
        onChange={setScrub}
        onCommit={(value) => {
          setScrub(null);
          usePlayer.getState().seek(value);
        }}
      />
      <View style={styles.times}>
        <Text style={styles.time}>{formatTime(shown)}</Text>
        <Text style={styles.time}>-{formatTime(Math.max(0, duration - shown))}</Text>
      </View>
    </View>
  );
}

function QueueView() {
  const t = useT();
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const radio = usePlayer((s) => s.radio);
  const upcoming = queue.slice(index + 1);
  return (
    <FlatList
      data={upcoming}
      keyExtractor={(track, i) => `${track.id}-${i}`}
      ListHeaderComponent={
        <View style={styles.queueHead}>
          <Text style={styles.queueTitle}>{t("player.upNext")}</Text>
          {radio ? <Text style={styles.queueHint}>{t("player.radioHint")}</Text> : null}
        </View>
      }
      renderItem={({ item, index: i }) => (
        <Press
          scale="row"
          haptic="select"
          onPress={() => void usePlayer.getState().jumpTo(index + 1 + i)}
          onLongPress={() => openTrackMenu(item)}
          hoverColor={whiteAlpha(0.06)}
          style={styles.queueRow}
        >
          <QueueArt track={item} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.queueSong} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.queueArtist} numberOfLines={1}>
              {artistLine(item.artists)}
            </Text>
          </View>
          <IconButton
            name="remove-circle-outline"
            size={20}
            color={whiteAlpha(0.5)}
            onPress={() => usePlayer.getState().removeFromQueue(index + 1 + i)}
          />
        </Press>
      )}
      contentContainerStyle={{ paddingBottom: space(10) }}
    />
  );
}

// pc: liner's full-screen player, cover and controls on the left, the lyrics (or
// the queue) filling the right half
function DesktopPlayer({ track }: { track: NonNullable<ReturnType<typeof usePlayer.getState>["queue"][number]> }) {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const effects = usePlayer((s) => s.effects);
  const error = usePlayer((s) => s.error);
  const liked = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  const saved = useLibrary((s) => Boolean(s.downloads[track.id]));
  const busy = useLibrary((s) => Boolean(s.downloading[track.id]));
  const [mode, setMode] = useState<"lyrics" | "queue">("lyrics");
  const cover = useSquareArt(track);
  const art = Math.max(200, Math.min(width * 0.32, height - 330, 460));
  const effectsOn =
    effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || effects.eqOn || (!effects.linked && effects.semitones !== 0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") router.back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: "#09090B", ...( { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 200 } as object) }]}>
      <AmbientBackground uri={cover} dim={0.32} fadeTo={blackAlpha(0.85)} />
      <View style={styles.dTop}>
        <IconButton name="chevron-down" size={26} onPress={() => router.back()} label={t("common.close")} />
        <View style={{ flex: 1 }} />
        <IconButton name="ellipsis-horizontal" size={22} onPress={() => openTrackMenu(track)} label={t("common.more")} />
      </View>
      <View style={styles.dBody}>
        <View style={styles.dLeft}>
          <View style={{ width: art }}>
            <Artwork uri={cover} size={art} style={{ borderRadius: 14 }} />
            <View style={styles.titleRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {track.title}
                </Text>
                <Press
                  scale={1}
                  disabled={!track.artists[0]?.id}
                  onPress={() => {
                    router.back();
                    router.push(`/collection/artist/${track.artists[0].id}`);
                  }}
                >
                  <Text style={styles.artist} numberOfLines={1}>
                    {artistLine(track.artists)}
                  </Text>
                </Press>
              </View>
              <HeartButton liked={liked} size={24} onPress={() => useLibrary.getState().toggleLike(track)} />
            </View>
            {error ? <Text style={styles.error} numberOfLines={2}>{error}</Text> : null}
            <Timeline />
            <Controls />
            <View style={styles.tools}>
              <IconButton
                name={saved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                size={22}
                color={saved ? colors.secondary : busy ? colors.secondary : whiteAlpha(0.8)}
                onPress={() => {
                  if (saved) useLibrary.getState().removeDownload(track.id);
                  else void useLibrary.getState().download(track);
                }}
                label={saved ? t("common.downloaded") : t("common.download")}
              />
              <Press scale="button" haptic="select" onPress={() => router.push("/effects")} baseColor={effectsOn ? colors.text : whiteAlpha(0.12)} hoverColor={effectsOn ? colors.text : whiteAlpha(0.18)} style={styles.fxButton}>
                <IconButton
                  name="options-outline"
                  size={18}
                  color={effectsOn ? colors.bg : whiteAlpha(0.85)}
                  onPress={() => router.push("/effects")}
                />
                <Text style={[styles.fxLabel, effectsOn && { color: colors.bg }]}>
                  {effectsOn ? `x${effects.rate.toFixed(2)}${effects.reverb > 0 ? ` · ${t("effects.reverbShort")}` : ""}` : t("effects.title")}
                </Text>
              </Press>
              <IconButton
                name={mode === "queue" ? "chatbubble-ellipses-outline" : "list"}
                size={22}
                color={whiteAlpha(0.8)}
                onPress={() => setMode(mode === "queue" ? "lyrics" : "queue")}
                label={mode === "queue" ? t("common.lyrics") : t("common.queue")}
              />
            </View>
          </View>
        </View>
        <View style={styles.dRight}>{mode === "lyrics" ? <LyricsView track={track} /> : <QueueView />}</View>
      </View>
    </View>
  );
}

function PlayerContent() {
  const t = useT();
  // no swipe-to-dismiss while the timeline is being scrubbed
  useSheetDragLock();
  const desktop = useDesktop();
  const track = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const effects = usePlayer((s) => s.effects);
  const error = usePlayer((s) => s.error);
  const liked = useLibrary((s) => (track ? s.liked.some((t) => t.id === track.id) : false));
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<View_>("art");
  const saved = useLibrary((s) => (track ? Boolean(s.downloads[track.id]) : false));
  const busy = useLibrary((s) => (track ? Boolean(s.downloading[track.id]) : false));
  const scale = useRef(new Animated.Value(1)).current;

  // apple music: the cover settles back a little while paused
  useEffect(() => {
    Animated.spring(scale, { toValue: playing ? 1 : 0.86, useNativeDriver: true, speed: 12, bounciness: 6 }).start();
  }, [playing, scale]);

  const cover = useSquareArt(track);
  useEffect(() => {
    if (!track) router.back();
  }, [track]);
  if (!track) return null;
  if (desktop) return <DesktopPlayer track={track} />;

  const art = Math.min(width - space(14), 380);
  const effectsOn =
    effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || (!effects.linked && effects.semitones !== 0);

  return (
    <View style={styles.root}>
      {/* Quiet Obsidian: a flat #09090B canvas, the cover only whispers through at 14% */}
      {cover ? <Image source={{ uri: cover }} style={styles.tint} blurRadius={50} contentFit="cover" /> : null}

      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-down" size={28} onPress={() => router.back()} label={t("common.close")} />
        <Text style={styles.context} numberOfLines={1}>
          {artistLine(track.artists)}
        </Text>
        <IconButton name="ellipsis-horizontal" size={22} onPress={() => openTrackMenu(track)} label={t("common.more")} />
      </View>

      <View style={styles.switcher}>
        {(
          [
            ["art", t("common.song")],
            ["lyrics", t("common.lyrics")],
            ["queue", t("common.queue")],
          ] as [View_, string][]
        ).map(([id, label]) => {
          const active = mode === id;
          return (
            <Press
              key={id}
              scale="button"
              haptic="select"
              onPress={() => setMode(id)}
              accessibilityState={{ selected: active }}
              baseColor={active ? colors.elevated : "transparent"}
              hoverColor={colors.elevated}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, active && { color: colors.text }]} numberOfLines={1}>
                {label}
              </Text>
            </Press>
          );
        })}
      </View>

      {mode === "art" ? (
        <View style={styles.artArea}>
          <Animated.View style={[styles.artShadow, { transform: [{ scale }] }]}>
            <Artwork uri={cover} size={art} style={styles.artFrame} />
          </Animated.View>
        </View>
      ) : (
        <View style={styles.compactHead}>
          <Artwork uri={cover} size={54} style={{ borderRadius: 12 }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.compactTitle} numberOfLines={1}>
              {track.title}
            </Text>
            <Text style={styles.compactArtist} numberOfLines={1}>
              {artistLine(track.artists)}
            </Text>
          </View>
          <HeartButton liked={liked} onPress={() => useLibrary.getState().toggleLike(track)} />
        </View>
      )}

      {mode === "lyrics" ? (
        <View style={{ flex: 1 }}>
          <LyricsView track={track} />
        </View>
      ) : mode === "queue" ? (
        <View style={{ flex: 1 }}>
          <QueueView />
        </View>
      ) : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space(2) }]}>
        {mode === "art" ? (
          <View style={styles.titleRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={1}>
                {track.title}
              </Text>
              <Press
                scale={1}
                disabled={!track.artists[0]?.id}
                onPress={() => {
                  router.back();
                  router.push(`/collection/artist/${track.artists[0].id}`);
                }}
              >
                <Text style={styles.artist} numberOfLines={1}>
                  {artistLine(track.artists)}
                </Text>
              </Press>
            </View>
          </View>
        ) : null}

        {error ? <Text style={styles.error} numberOfLines={2}>{error}</Text> : null}
        <Timeline />
        <Controls big={mode === "art"} />

        <View style={styles.tools}>
          <HeartButton liked={liked} size={24} onPress={() => useLibrary.getState().toggleLike(track)} />
          <IconButton
            name={saved ? "arrow-down-circle" : "arrow-down-circle-outline"}
            size={22}
            color={saved ? colors.secondary : busy ? colors.secondary : whiteAlpha(0.8)}
            onPress={() => {
              if (saved) useLibrary.getState().removeDownload(track.id);
              else void useLibrary.getState().download(track);
            }}
            label={saved ? t("common.downloaded") : t("common.download")}
          />
          <Press scale="button" haptic="select" onPress={() => router.push("/effects")} baseColor={effectsOn ? colors.text : whiteAlpha(0.12)} hoverColor={effectsOn ? colors.text : whiteAlpha(0.18)} style={styles.fxButton}>
            <IconButton
              name="options-outline"
              size={18}
              color={effectsOn ? colors.bg : whiteAlpha(0.85)}
              onPress={() => router.push("/effects")}
            />
            <Text style={[styles.fxLabel, effectsOn && { color: colors.bg }]}>
              {effectsOn ? (effects.reverb > 0 ? `x${effects.rate.toFixed(2)} · ${t("effects.reverbShort")}` : `x${effects.rate.toFixed(2)}`) : t("effects.title")}
            </Text>
          </Press>
        </View>
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  // the blurred backdrop is scaled past the edges; keep it inside the screen
  root: { flex: 1, backgroundColor: colors.black, overflow: "hidden" },
  dTop: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(4), paddingTop: space(3) },
  // lyrics on the left, the cover and controls on the right
  dBody: { flex: 1, flexDirection: "row-reverse" },
  dLeft: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space(8), paddingBottom: space(6) },
  dRight: { flex: 1.15, paddingLeft: space(8) },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(3) },
  tint: { ...StyleSheet.absoluteFillObject, opacity: 0.14, transform: [{ scale: 2 }] },
  context: { ...type.subhead, flex: 1, textAlign: "center", marginHorizontal: space(2), fontWeight: "600", color: colors.secondary },
  switcher: {
    flexDirection: "row",
    alignSelf: "center",
    marginTop: space(2),
    padding: 3,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  segment: { minWidth: 86, height: 32, paddingHorizontal: space(3), borderRadius: 9, alignItems: "center", justifyContent: "center" },
  segmentActive: { backgroundColor: colors.elevated },
  segmentText: { ...type.subhead, fontSize: 13, fontWeight: "600", color: colors.secondary },
  artFrame: { borderRadius: 18, borderWidth: 1, borderColor: whiteAlpha(0.08) },
  artArea: { flex: 1, alignItems: "center", justifyContent: "center" },
  artShadow: {
    elevation: 20,
  },
  compactHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingHorizontal: space(6),
    paddingVertical: space(3),
  },
  compactTitle: { ...type.headline, fontWeight: "700" },
  compactArtist: { ...type.subhead, color: whiteAlpha(0.65) },
  bottom: { paddingHorizontal: space(7) },
  titleRow: { flexDirection: "row", alignItems: "center", marginBottom: space(3) },
  title: { ...type.title },
  artist: { ...type.body, fontSize: 18, color: whiteAlpha(0.65), marginTop: 2 },
  error: { ...type.caption, color: colors.danger, marginBottom: space(1) },
  times: { direction: "ltr", flexDirection: "row", justifyContent: "space-between", marginTop: -2 },
  time: { ...type.caption, color: whiteAlpha(0.55), fontVariant: ["tabular-nums"] },
  controls: {
    direction: "ltr",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space(3),
    marginBottom: space(4),
  },
  repeatOne: { ...type.micro, position: "absolute", right: 8, top: 8, color: colors.accent, fontWeight: "700", letterSpacing: 0 },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  playBig: { width: 74, height: 74, borderRadius: 20 },
  tools: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fxButton: {
    flexDirection: "row",
    alignItems: "center",
    height: 40,
    paddingRight: space(3.5),
    paddingLeft: space(1),
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
    fxLabel: { ...type.subhead, fontSize: 13, color: whiteAlpha(0.9), fontWeight: "700" },
  queueHead: { paddingHorizontal: space(6), paddingTop: space(2), paddingBottom: space(2) },
  queueTitle: { ...type.title },
  queueHint: { ...type.subhead, fontSize: 13, color: whiteAlpha(0.55), marginTop: 2 },
  queueRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(6), paddingVertical: space(2) },
  queueSong: { ...type.bodyStrong },
  queueArtist: { ...type.subhead, fontSize: 13, color: whiteAlpha(0.6) },
});

export default function PlayerScreen() {
  // a native modal is its own touch root: the scrubber's gesture needs a handler root inside it
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PlayerContent />
    </GestureHandlerRootView>
  );
}

function QueueArt({ track }: { track: Track }) {
  return <Artwork uri={useSquareArt(track)} size={44} />;
}
