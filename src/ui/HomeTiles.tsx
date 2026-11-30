import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { Mix } from "../services/mixes";
import type { Track } from "../services/types";
import { Artwork } from "./components";
import { colors, radius, space, whiteAlpha, blackAlpha, fontSize } from "./theme";
import { usePlayer } from "../store/player";

// spotify's "quick picks": two columns of compact tiles at the top of home
export const QuickTile = memo(function QuickTile({ track, onPress }: { track: Track; onPress: () => void }) {
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  const playing = usePlayer((state) => state.playing);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.quick, pressed && { opacity: 0.75 }]}>
      <Artwork uri={track.artwork} size={56} style={{ borderRadius: 0 }} />
      <Text style={[styles.quickTitle, active && { color: colors.accent }]} numberOfLines={2}>
        {track.title}
      </Text>
      {active && playing ? <View style={styles.dot} /> : null}
    </Pressable>
  );
});

export function QuickGrid({ tracks, onPlay }: { tracks: Track[]; onPlay: (track: Track) => void }) {
  return (
    <View style={styles.grid}>
      {tracks.slice(0, 6).map((track) => (
        <View key={track.id} style={styles.cell}>
          <QuickTile track={track} onPress={() => onPlay(track)} />
        </View>
      ))}
    </View>
  );
}

// a 2x2 collage of the mix's covers with its name across the bottom
export const MixCover = memo(function MixCover({ mix, size }: { mix: Mix; size: number }) {
  const covers = (mix.covers.length >= 4 ? mix.covers.slice(0, 4) : [mix.covers[0] ?? ""]).map((uri) =>
    uri.replace("/hq720.jpg", "/hqdefault.jpg"),
  );
  const cell = covers.length === 4 ? size / 2 : size;
  return (
    <View style={[styles.cover, { width: size, height: size }]}>
      <View style={styles.collage}>
        {covers.map((uri, i) => (
          <View key={`${uri}-${i}`} style={{ width: cell, height: cell, overflow: "hidden" }}>
            <Image
              source={uri ? { uri } : undefined}
              style={[StyleSheet.absoluteFill, /ytimg\.com/.test(uri) && { transform: [{ scale: 1.34 }] }]}
              contentFit="cover"
            />
          </View>
        ))}
      </View>
      <LinearGradient colors={["transparent", blackAlpha(0.75)]} style={StyleSheet.absoluteFill} />
      <Text style={[styles.mixLabel, { fontSize: size * 0.17 }]}>{mix.title.toUpperCase()}</Text>
      <View style={styles.mixBar} />
    </View>
  );
});

export function MixTile({ mix, size = 160, onPress }: { mix: Mix; size?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: size, opacity: pressed ? 0.75 : 1 }]}>
      <MixCover mix={mix} size={size} />
      <Text style={styles.mixSubtitle} numberOfLines={2}>
        {mix.subtitle}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space(3), gap: space(2), marginTop: space(4) },
  cell: { width: "48.6%" },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2.5),
    height: 56,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: whiteAlpha(0.1),
    paddingRight: space(2),
  },
  quickTitle: { flex: 1, color: colors.text, fontSize: fontSize.small, fontWeight: "700" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  cover: { borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.elevated },
  collage: { flexDirection: "row", flexWrap: "wrap" },
  mixLabel: {
    position: "absolute",
    left: space(3),
    bottom: space(4),
    color: colors.white,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  mixBar: { position: "absolute", left: 0, right: 0, bottom: 0, height: 4, backgroundColor: colors.accent },
  mixSubtitle: { color: colors.secondary, fontSize: fontSize.small, marginTop: space(2), lineHeight: 17 },
});
