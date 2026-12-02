import { memo, type ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "../ui/Text";
import { Skeleton } from "../ui/Skeleton";
import { usePlayer } from "../store/player";
import { Press } from "../ui/Press";
import { enterItem } from "../ui/motion";
import { colors, space, type, whiteAlpha } from "../ui/theme";

export interface QuickItem {
  key: string;
  title: string;
  /** the song this tile plays, to mark it while it plays */
  trackId?: string;
  art: (size: number) => ReactNode;
  onPress: () => void;
}

const TILE = 56;
const ART = 44;
const GAP = space(2);

/** 4, 6 or 8 tiles: never a half-empty row */
export const quickCount = (n: number) => (n >= 8 ? 8 : n >= 6 ? 6 : n >= 4 ? 4 : 0);

const Tile = memo(function Tile({ item, width, order }: { item: QuickItem; width: number; order: number }) {
  const active = usePlayer((state) => Boolean(item.trackId) && state.queue[state.index]?.id === item.trackId);
  return (
    <Animated.View entering={enterItem(order)}>
      <Press scale="row" haptic="select" onPress={item.onPress} baseColor={colors.surface} hoverColor={colors.elevated} style={[styles.tile, { width }]}>
        <View style={styles.art}>{item.art(ART)}</View>
        <Text style={[styles.title, active && { color: colors.accent }]} numberOfLines={2}>
          {item.title}
        </Text>
      </Press>
    </Animated.View>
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
      {shown.map((item, i) => (
        <Tile key={item.key} item={item} width={width} order={i} />
      ))}
    </View>
  );
}

export function QuickGridSkeleton() {
  const width = useCellWidth();
  return (
    <View style={styles.grid}>
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} width={width} height={TILE} radiusValue={12} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: space(4), marginTop: space(4) },
  tile: {
    flexDirection: "row",
    alignItems: "center",
    height: TILE,
    padding: 6,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.07),
  },
  art: { width: ART, height: ART, borderRadius: 8, overflow: "hidden" },
  title: { ...type.bodyStrong, flex: 1, fontSize: 13, fontWeight: "600", paddingHorizontal: space(2.5) },
});
