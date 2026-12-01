import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../ui/Text";
import { Skeleton } from "../ui/Skeleton";
import { usePlayer } from "../store/player";
import { colors, fontSize, radius, space } from "../ui/theme";

export interface QuickItem {
  key: string;
  title: string;
  /** the song this tile plays, to mark it while it plays */
  trackId?: string;
  art: (size: number) => ReactNode;
  onPress: () => void;
}

const TILE = 56;
const GAP = space(2);

/** 4, 6 or 8 tiles: never a half-empty row */
export const quickCount = (n: number) => (n >= 8 ? 8 : n >= 6 ? 6 : n >= 4 ? 4 : 0);

const Tile = memo(function Tile({ item, width }: { item: QuickItem; width: number }) {
  const active = usePlayer((state) => Boolean(item.trackId) && state.queue[state.index]?.id === item.trackId);
  return (
    <Pressable onPress={item.onPress} style={({ pressed }) => [styles.tile, { width }, pressed && { opacity: 0.75 }]}>
      <View style={styles.art}>{item.art(TILE)}</View>
      <Text style={[styles.title, active && { color: colors.accent }]} numberOfLines={2}>
        {item.title}
      </Text>
    </Pressable>
  );
});

function useCellWidth() {
  const { width } = useWindowDimensions();
  return Math.floor((width - space(4) * 2 - GAP) / 2);
}

// spotify's top grid: two columns of compact tiles
export function QuickGrid({ items }: { items: QuickItem[] }) {
  const width = useCellWidth();
  const shown = items.slice(0, quickCount(items.length));
  if (!shown.length) return null;
  return (
    <View style={styles.grid}>
      {shown.map((item) => (
        <Tile key={item.key} item={item} width={width} />
      ))}
    </View>
  );
}

export function QuickGridSkeleton() {
  const width = useCellWidth();
  return (
    <View style={styles.grid}>
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} width={width} height={TILE} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: space(4), marginTop: space(4) },
  tile: { flexDirection: "row", alignItems: "center", height: TILE, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.surface },
  art: { width: TILE, height: TILE },
  title: { flex: 1, color: colors.text, fontSize: fontSize.small, fontWeight: "700", paddingHorizontal: space(2.5) },
});
