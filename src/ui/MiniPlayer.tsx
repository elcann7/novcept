import { useEffect, useRef } from "react";
import { Animated, PanResponder, StyleSheet, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Text } from "./Text";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Artwork } from "./components";
import { Press } from "./Press";
import { HeartButton, PlayPauseIcon } from "./feedback";
import { fadeIn } from "./motion";
import { useSquareArt } from "../services/squareArt";
import { colors, radius, space, whiteAlpha, blackAlpha, type } from "./theme";
import { artistLine } from "../services/types";
import { usePlayer } from "../store/player";
import { useLibrary } from "../store/library";
import { useDesktop } from "./desktop/desktop";
import { useT } from "../i18n";

const SWIPE = 70;

// spotify-style floating player above the tab bar, tinted by the artwork itself
// (a heavily blurred copy of the cover sits behind it)
export function MiniPlayer({ variant = "card" }: { variant?: "card" | "accessory" }) {
  const t = useT();
  const accessory = variant === "accessory";
  const track = usePlayer((state) => state.queue[state.index]);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const progress = usePlayer((state) => (state.duration > 0 ? state.position / state.duration : 0));
  const liked = useLibrary((state) => (track ? state.liked.some((t) => t.id === track.id) : false));
  const shift = useRef(new Animated.Value(0)).current;
  const cover = useSquareArt(track);
  const desktop = useDesktop();
  // the progress bar glides between the position ticks instead of stepping
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = withTiming(Math.min(1, progress), { duration: 320, easing: Easing.linear });
  }, [progress, fill]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => shift.setValue(g.dx * 0.6),
      onPanResponderRelease: (_, g) => {
        if (g.dx < -SWIPE || g.vx < -0.8) void usePlayer.getState().next();
        else if (g.dx > SWIPE || g.vx > 0.8) void usePlayer.getState().previous();
        Animated.spring(shift, { toValue: 0, useNativeDriver: true, bounciness: 6 }).start();
      },
      onPanResponderTerminate: () =>
        Animated.spring(shift, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  // pc: the shell's player bar replaces it
  if (!track || desktop) return null;

  return (
    <View style={accessory ? styles.accessoryWrap : styles.wrap} pointerEvents="box-none">
      <Press
        scale={0.98}
        onPress={() => router.push("/player")}
        style={accessory ? styles.accessory : styles.card}
        {...pan.panHandlers}
      >
        {/* on the tab bar accessory the system draws the glass behind us */}
        {accessory ? null : (
          <Reanimated.View key={track.id} entering={fadeIn} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: cover }} style={styles.tint} blurRadius={40} contentFit="cover" />
            <View style={styles.shade} />
          </Reanimated.View>
        )}
        <Animated.View style={[styles.content, { transform: [{ translateX: shift }] }]}>
          {/* a new song fades its cover and names in */}
          <Reanimated.View key={track.id} entering={fadeIn} style={styles.content}>
            <Artwork uri={cover} size={40} />
            <View style={styles.text}>
              <Text style={styles.title} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {artistLine(track.artists)}
              </Text>
            </View>
          </Reanimated.View>
        </Animated.View>
        <HeartButton
          liked={liked}
          size={22}
          onPress={() => useLibrary.getState().toggleLike(track)}
        />
        <Press
          scale="button"
          haptic="light"
          hitSlop={4}
          onPress={() => usePlayer.getState().toggle()}
          accessibilityLabel={playing ? t("common.pause") : t("common.play")}
          style={styles.playButton}
        >
          <PlayPauseIcon playing={playing} loading={loading} size={26} />
        </Press>
        <View style={[styles.progressTrack, accessory && { left: space(4), right: space(4) }]}>
          <Reanimated.View style={[styles.progress, fillStyle]} />
        </View>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: space(2), paddingBottom: space(1.5) },
  accessoryWrap: { flex: 1 },
  accessory: { flex: 1, flexDirection: "row", alignItems: "center", paddingLeft: space(3), paddingRight: space(1.5) },
  card: {
    height: 58,
    borderRadius: radius.md,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: space(2),
    paddingRight: space(1),
    backgroundColor: colors.elevated,
  },
  tint: { ...StyleSheet.absoluteFill, transform: [{ scale: 2.5 }] },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: blackAlpha(0.45) },
  content: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(2.5), minWidth: 0 },
  text: { flex: 1, minWidth: 0 },
  title: { ...type.bodyStrong, fontSize: 14 },
  artist: { ...type.caption, color: whiteAlpha(0.7), fontWeight: "400", fontSize: 13, marginTop: 1 },
  playButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  progressTrack: {
    position: "absolute",
    left: space(2),
    right: space(2),
    bottom: 0,
    height: 2,
    backgroundColor: whiteAlpha(0.2),
    borderRadius: 1,
  },
  progress: { height: 2, backgroundColor: colors.text, borderRadius: 1 },
});
