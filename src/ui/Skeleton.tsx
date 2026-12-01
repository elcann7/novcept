import { useEffect, useState } from "react";
import { View, type DimensionValue, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import { colors, radius, space, whiteAlpha } from "./theme";

const SWEEP_MS = 1200;

// a placeholder block shaped like the content that is loading: a soft highlight travels across it
// once every 1.2 s. with reduced motion it stays a still block.
export function Skeleton({
  width,
  height,
  round,
  radiusValue = radius.sm,
  style,
}: {
  width?: DimensionValue;
  height: number;
  round?: boolean;
  radiusValue?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [w, setW] = useState(0);
  const reduced = useReducedMotion();
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    sweep.value = 0;
    sweep.value = withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => cancelAnimation(sweep);
  }, [reduced, sweep]);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -w + sweep.value * w * 2 }] }));
  return (
    <View
      onLayout={(event: LayoutChangeEvent) => setW(event.nativeEvent.layout.width)}
      style={[
        { width, height, backgroundColor: colors.surface, borderRadius: round ? 999 : radiusValue, overflow: "hidden" },
        style,
      ]}
    >
      {reduced || !w ? null : (
        <Animated.View style={[{ position: "absolute", top: 0, bottom: 0, width: w }, band]}>
          <LinearGradient
            colors={["transparent", whiteAlpha(0.05), "transparent"]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1 }}
          />
        </Animated.View>
      )}
    </View>
  );
}

/** a list of rows shaped like TrackRow, while a page's songs load */
export function RowsSkeleton({ count = 8, art = 48 }: { count?: number; art?: number }) {
  return (
    <View>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), paddingVertical: space(2) }}>
          <Skeleton width={art} height={art} />
          <View style={{ flex: 1 }}>
            <Skeleton width={`${62 - (i % 3) * 10}%`} height={14} />
            <Skeleton width={`${38 + (i % 2) * 8}%`} height={12} style={{ marginTop: space(2) }} />
          </View>
        </View>
      ))}
    </View>
  );
}
