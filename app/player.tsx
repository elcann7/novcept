import { useEffect, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../src/ui/Text";
import { AmbientBackground } from "../src/ui/AmbientBackground";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Artwork, IconButton } from "../src/ui/components";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Slider } from "../src/ui/Slider";
import { useSheetDragLock } from "../src/ui/dragLock";
import { LyricsView } from "../src/ui/player/LyricsView";
import { openTrackMenu } from "../src/ui/TrackMenu";
import { colors, formatTime, space, whiteAlpha, blackAlpha, fontSize } from "../src/ui/theme";
import type { Track } from "../src/services/types";
import { artistLine } from "../src/services/types";
import { useSquareArt } from "../src/services/squareArt";
import { usePlayer, NORMAL_EFFECTS } from "../src/store/player";
import { useLibrary } from "../src/store/library";
import { useDesktop } from "../src/ui/desktop/desktop";

type View_ = "art" | "lyrics" | "queue";

function Controls({ big }: { big?: boolean }) {
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const repeat = usePlayer((s) => s.repeat);
  const shuffle = usePlayer((s) => s.shuffle);
  const player = usePlayer.getState();
  return (
    <View style={styles.controls}>
      <IconButton
        name="shuffle"
        size={22}
        color={shuffle ? colors.accent : whiteAlpha(0.75)}
        onPress={() => player.setShuffle(!shuffle)}
        label="Shuffle"
      />
      <IconButton name="play-back" size={big ? 38 : 32} onPress={() => void player.previous()} label="Previous" />
      <Pressable
        onPress={() => player.toggle()}
        style={({ pressed }) => [styles.playButton, big && styles.playBig, pressed && { transform: [{ scale: 0.94 }] }]}
        accessibilityLabel={playing ? "Pause" : "Play"}
      >
        <IconButton
          name={loading ? "ellipsis-horizontal" : playing ? "pause" : "play"}
          size={big ? 40 : 32}
          color={colors.bg}
          onPress={() => player.toggle()}
        />
      </Pressable>
      <IconButton name="play-forward" size={big ? 38 : 32} onPress={() => void player.next()} label="Next" />
      <IconButton
        name={repeat === "one" ? "repeat" : "repeat"}
        size={22}
        color={repeat === "off" ? whiteAlpha(0.75) : colors.accent}
        onPress={() => player.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")}
        label="Repeat"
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
          <Text style={styles.queueTitle}>Növbəti</Text>
          {radio ? <Text style={styles.queueHint}>Radio: zövqünə uyğun davam edir</Text> : null}
        </View>
      }
      renderItem={({ item, index: i }) => (
        <Pressable
          onPress={() => void usePlayer.getState().jumpTo(index + 1 + i)}
          onLongPress={() => openTrackMenu(item)}
          style={({ pressed }) => [styles.queueRow, pressed && { opacity: 0.6 }]}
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
        </Pressable>
      )}
      contentContainerStyle={{ paddingBottom: space(10) }}
    />
  );
}

// pc: liner's full-screen player, cover and controls on the left, the lyrics (or
// the queue) filling the right half
function DesktopPlayer({ track }: { track: NonNullable<ReturnType<typeof usePlayer.getState>["queue"][number]> }) {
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

  return (
    <View style={styles.root}>
      <AmbientBackground uri={cover} dim={0.32} fadeTo={blackAlpha(0.85)} />
      <View style={styles.dTop}>
        <IconButton name="chevron-down" size={26} onPress={() => router.back()} label="Close" />
        <View style={{ flex: 1 }} />
        <IconButton name="ellipsis-horizontal" size={22} onPress={() => openTrackMenu(track)} label="More" />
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
                <Pressable
                  disabled={!track.artists[0]?.id}
                  onPress={() => {
                    router.back();
                    router.push(`/collection/artist/${track.artists[0].id}`);
                  }}
                >
                  <Text style={styles.artist} numberOfLines={1}>
                    {artistLine(track.artists)}
                  </Text>
                </Pressable>
              </View>
              <IconButton
                name={liked ? "heart" : "heart-outline"}
                size={24}
                color={liked ? colors.accent : colors.text}
                onPress={() => useLibrary.getState().toggleLike(track)}
                label="Like"
              />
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
                label={saved ? "Downloaded" : "Download"}
              />
              <Pressable onPress={() => router.push("/effects")} style={[styles.fxButton, effectsOn && styles.fxOn]}>
                <IconButton
                  name="options-outline"
                  size={18}
                  color={effectsOn ? colors.bg : whiteAlpha(0.85)}
                  onPress={() => router.push("/effects")}
                />
                <Text style={[styles.fxLabel, effectsOn && { color: colors.bg }]}>
                  {effectsOn ? `x${effects.rate.toFixed(2)}${effects.reverb > 0 ? " · yankı" : ""}` : "Effektlər"}
                </Text>
              </Pressable>
              <IconButton
                name={mode === "queue" ? "chatbubble-ellipses-outline" : "list"}
                size={22}
                color={whiteAlpha(0.8)}
                onPress={() => setMode(mode === "queue" ? "lyrics" : "queue")}
                label={mode === "queue" ? "Lyrics" : "Queue"}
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

  useEffect(() => {
    if (!track) router.back();
  }, [track]);
  if (!track) return null;
  if (desktop) return <DesktopPlayer track={track} />;

  const cover = useSquareArt(track);
  const art = Math.min(width - space(14), 380);
  const effectsOn =
    effects.rate !== NORMAL_EFFECTS.rate || effects.reverb > 0 || (!effects.linked && effects.semitones !== 0);

  return (
    <View style={styles.root}>
      <AmbientBackground uri={cover} dim={0.32} fadeTo={blackAlpha(0.85)} />

      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-down" size={28} onPress={() => router.back()} label="Close" />
        <View style={styles.grabber} />
        <IconButton name="ellipsis-horizontal" size={22} onPress={() => openTrackMenu(track)} label="More" />
      </View>

      {mode === "art" ? (
        <View style={styles.artArea}>
          <Animated.View style={[styles.artShadow, { transform: [{ scale }] }]}>
            <Artwork uri={cover} size={art} style={{ borderRadius: 14 }} />
          </Animated.View>
        </View>
      ) : (
        <View style={styles.compactHead}>
          <Artwork uri={cover} size={54} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.compactTitle} numberOfLines={1}>
              {track.title}
            </Text>
            <Text style={styles.compactArtist} numberOfLines={1}>
              {artistLine(track.artists)}
            </Text>
          </View>
          <IconButton
            name={liked ? "heart" : "heart-outline"}
            color={liked ? colors.accent : colors.text}
            onPress={() => useLibrary.getState().toggleLike(track)}
          />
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
              <Pressable
                disabled={!track.artists[0]?.id}
                onPress={() => {
                  router.back();
                  router.push(`/collection/artist/${track.artists[0].id}`);
                }}
              >
                <Text style={styles.artist} numberOfLines={1}>
                  {artistLine(track.artists)}
                </Text>
              </Pressable>
            </View>
            <IconButton
              name={liked ? "heart" : "heart-outline"}
              size={26}
              color={liked ? colors.accent : colors.text}
              onPress={() => useLibrary.getState().toggleLike(track)}
              label="Like"
            />
          </View>
        ) : null}

        {error ? <Text style={styles.error} numberOfLines={2}>{error}</Text> : null}
        <Timeline />
        <Controls big={mode === "art"} />

        <View style={styles.tools}>
          <IconButton
            name="chatbubble-ellipses-outline"
            size={22}
            color={mode === "lyrics" ? colors.accent : whiteAlpha(0.8)}
            onPress={() => setMode(mode === "lyrics" ? "art" : "lyrics")}
            label="Lyrics"
          />
          <IconButton
            name={saved ? "arrow-down-circle" : "arrow-down-circle-outline"}
            size={22}
            color={saved ? colors.secondary : busy ? colors.secondary : whiteAlpha(0.8)}
            onPress={() => {
              if (saved) useLibrary.getState().removeDownload(track.id);
              else void useLibrary.getState().download(track);
            }}
            label={saved ? "Downloaded" : "Download"}
          />
          <Pressable onPress={() => router.push("/effects")} style={[styles.fxButton, effectsOn && styles.fxOn]}>
            <IconButton
              name="options-outline"
              size={18}
              color={effectsOn ? colors.bg : whiteAlpha(0.85)}
              onPress={() => router.push("/effects")}
            />
            <Text style={[styles.fxLabel, effectsOn && { color: colors.bg }]}>
              {effectsOn ? (effects.reverb > 0 ? `x${effects.rate.toFixed(2)} · yankı` : `x${effects.rate.toFixed(2)}`) : "Effektlər"}
            </Text>
          </Pressable>
          <IconButton
            name="list"
            size={22}
            color={mode === "queue" ? colors.accent : whiteAlpha(0.8)}
            onPress={() => setMode(mode === "queue" ? "art" : "queue")}
            label="Queue"
          />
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
  grabber: { width: 38, height: 5, borderRadius: 3, backgroundColor: whiteAlpha(0.35) },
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
  compactTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  compactArtist: { color: whiteAlpha(0.65), fontSize: fontSize.subhead },
  bottom: { paddingHorizontal: space(7) },
  titleRow: { flexDirection: "row", alignItems: "center", marginBottom: space(3) },
  title: { color: colors.text, fontSize: fontSize.title, fontWeight: "700", letterSpacing: -0.3 },
  artist: { color: whiteAlpha(0.65), fontSize: fontSize.lg, marginTop: 2 },
  error: { color: colors.danger, fontSize: fontSize.caption, marginBottom: space(1) },
  times: { flexDirection: "row", justifyContent: "space-between", marginTop: -2 },
  time: { color: whiteAlpha(0.55), fontSize: fontSize.caption, fontVariant: ["tabular-nums"] },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space(3),
    marginBottom: space(4),
  },
  repeatOne: { position: "absolute", right: 4, top: 6, color: colors.accent, fontSize: fontSize.nano, fontWeight: "700" },
  playButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  playBig: { width: 74, height: 74, borderRadius: 37 },
  tools: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fxButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: space(3.5),
    paddingLeft: space(1),
    borderRadius: 999,
    backgroundColor: whiteAlpha(0.12),
  },
  fxOn: { backgroundColor: colors.text },
  fxLabel: { color: whiteAlpha(0.9), fontSize: fontSize.small, fontWeight: "700" },
  queueHead: { paddingHorizontal: space(6), paddingTop: space(2), paddingBottom: space(2) },
  queueTitle: { color: colors.text, fontSize: fontSize.lg, fontWeight: "700" },
  queueHint: { color: whiteAlpha(0.55), fontSize: fontSize.small, marginTop: 2 },
  queueRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(6), paddingVertical: space(2) },
  queueSong: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  queueArtist: { color: whiteAlpha(0.6), fontSize: fontSize.small },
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
