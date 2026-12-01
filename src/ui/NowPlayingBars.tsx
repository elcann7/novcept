// phone: the now-playing marker, 3 equalizer bars. they move while playing and hold a
// still shape when paused or with reduced motion (reanimated, on the ui thread).
import { useT } from "../i18n";
import { memo, useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { colors } from "./theme";

const SIZE = 12;
const REST = [0.5, 1, 0.7];
const PEAK = [1, 0.35, 0.9];
const MS = [520, 430, 610];

function Bar({ index, moving }: { index: number; moving: boolean }) {
  const h = useSharedValue(REST[index]!);
  useEffect(() => {
    cancelAnimation(h);
    if (!moving) {
      h.value = withTiming(REST[index]!, { duration: 160 });
      return;
    }
    h.value = withRepeat(withTiming(PEAK[index]!, { duration: MS[index]!, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(h);
  }, [moving, index, h]);
  const style = useAnimatedStyle(() => ({ height: Math.max(2, h.value * SIZE) }));
  return <Animated.View style={[styles.bar, style]} />;
}

export const NowPlayingBars = memo(function NowPlayingBars({ playing }: { playing: boolean }) {
  const t = useT();
  const reduce = useReducedMotion();
  return (
    <View style={styles.box} accessibilityLabel={t("player.nowPlaying")} accessible>
      {[0, 1, 2].map((i) => (
        <Bar key={i} index={i} moving={playing && !reduce} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { width: SIZE, height: SIZE, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" },
  bar: { width: 3, borderRadius: 1, backgroundColor: colors.text },
});
