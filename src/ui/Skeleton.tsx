import { useEffect, useRef } from "react";
import { Animated, Platform, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "./theme";

// a placeholder block shaped like the content that is loading (a slow, plain fade)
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
  const fade = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const native = Platform.OS !== "web";
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fade, { toValue: 1, duration: 800, useNativeDriver: native }),
        Animated.timing(fade, { toValue: 0.55, duration: 800, useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [fade]);
  return (
    <Animated.View
      style={[
        { width, height, backgroundColor: colors.surface, opacity: fade, borderRadius: round ? 999 : radiusValue },
        style,
      ]}
    />
  );
}
