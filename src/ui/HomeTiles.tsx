import { memo, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { Image } from "expo-image";
import type { Mix } from "../services/mixes";
import type { Track } from "../services/types";
import { Artwork } from "./components";
import { AppIcon } from "./icons";
import { colors, radius, space, whiteAlpha, blackAlpha, fontSize } from "./theme";
import { usePlayer } from "../store/player";
import { MIX_GRID, MIX_GRID_SMALL, coverSources, isVideoThumb } from "../cover/core";
import { Rings } from "../cover/Rings";
import { useCoverCells } from "../cover/useCover";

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

// the mix cover: concentric rings coloured from its lead cover (a ripple that started off frame).
// the plain cover shows while the rings are computed, or when the picture can't be read.
export const MixCover = memo(function MixCover({ mix, size }: { mix: Mix; size: number }) {
  const sources = useMemo(() => coverSources(mix.covers), [mix.covers]);
  const small = size <= 72;
  const cells = useCoverCells(small ? `${mix.id}.s` : mix.id, sources, small ? MIX_GRID_SMALL : MIX_GRID);
  const uri = sources[0];
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [uri]);
  // never a blank square: rings when computed, else the plain picture, else a note icon
  return (
    <View style={[styles.cover, { width: size, height: size }]}>
      {cells ? (
        <Rings cells={cells} id={mix.id} size={size} />
      ) : uri && !broken ? (
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, isVideoThumb(uri) && { transform: [{ scale: 1.34 }] }]}
          contentFit="cover"
          onError={() => setBroken(true)}
        />
      ) : (
        <View style={styles.fallback}>
          <AppIcon name="musical-notes" size={size * 0.3} color={colors.tertiary} />
        </View>
      )}
    </View>
  );
});

export function MixTile({ mix, size = 160, onPress }: { mix: Mix; size?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: size, opacity: pressed ? 0.75 : 1 }]}>
      <MixCover mix={mix} size={size} />
      <Text style={styles.mixTitle} numberOfLines={1}>
        {mix.title}
      </Text>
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
  fallback: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.elevated },
  cover: { borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.bg },
  mixTitle: { color: colors.text, fontSize: fontSize.body, fontWeight: "600", marginTop: space(2) },
  mixSubtitle: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2, lineHeight: 17 },
});
