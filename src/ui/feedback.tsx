// small state-change animations shared by every screen: the heart that pops, the play/pause glyph
// that cross-fades, a text link that underlines on hover. built on motion.ts + Press.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { AppIcon } from "./icons";
import { Press, haptic } from "./Press";
import { Text } from "./Text";
import { duration, easing, spring } from "./motion";
import { colors, type } from "./theme";
import { useT } from "../i18n";

/** a stack of glyphs of which one shows: the others fade out while the new one fades in from 0.8 scale */
function Layer({ visible, children, size }: { visible: boolean; children: ReactNode; size: number }) {
  const v = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    v.value = withTiming(visible ? 1 : 0, { duration: duration.quick, easing: easing.out });
  }, [visible, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: 0.8 + 0.2 * v.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[styles.layer, { width: size, height: size }, style]}>
      {children}
    </Animated.View>
  );
}

export function PlayPauseIcon({
  playing,
  loading,
  size,
  color = colors.text,
}: {
  playing: boolean;
  loading?: boolean;
  size: number;
  color?: string;
}) {
  const state = loading ? "loading" : playing ? "pause" : "play";
  return (
    <View style={{ width: size, height: size }}>
      <Layer visible={state === "play"} size={size}>
        <AppIcon name="play" size={size} color={color} />
      </Layer>
      <Layer visible={state === "pause"} size={size}>
        <AppIcon name="pause" size={size} color={color} />
      </Layer>
      <Layer visible={state === "loading"} size={size}>
        <AppIcon name="ellipsis-horizontal" size={size} color={color} />
      </Layer>
    </View>
  );
}

/** the like button: 1 -> 1.28 -> 1 on a pop spring, the outline turns into the fill at the peak */
export function HeartButton({
  liked,
  onPress,
  size = 24,
  idleColor = colors.text,
  style,
  label,
}: {
  liked: boolean;
  onPress: () => void;
  size?: number;
  idleColor?: string;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  const t = useT();
  const scale = useSharedValue(1);
  // the fill appears a beat after the press, at the top of the pop
  const [filled, setFilled] = useState(liked);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (liked) {
      scale.value = withSequence(withSpring(1.28, spring.pop), withSpring(1, spring.pop));
      const timer = setTimeout(() => setFilled(true), 70);
      return () => clearTimeout(timer);
    }
    setFilled(false);
  }, [liked, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const box = Math.max(40, size + 16);
  return (
    <Press
      scale="button"
      haptic={liked ? undefined : "success"}
      onPress={onPress}
      accessibilityLabel={label ?? t("common.like")}
      accessibilityState={{ selected: liked }}
      hitSlop={4}
      hoverColor="rgba(255,255,255,0.08)"
      style={[{ width: box, height: box, borderRadius: box / 2, alignItems: "center", justifyContent: "center" }, style]}
    >
      <Animated.View style={pop}>
        <AppIcon name={filled ? "heart" : "heart-outline"} size={size} color={filled ? colors.accent : idleColor} />
      </Animated.View>
    </Press>
  );
}

/** "Hamısını göstər": secondary, turns white and underlines on hover */
export function TextLink({ label, onPress, style }: { label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Press scale={0.96} onPress={onPress} hitSlop={10} haptic="select" style={style}>
      {({ hovered }) => (
        <Text
          style={[
            type.caption,
            { fontWeight: "600", color: hovered ? colors.text : colors.secondary },
            hovered && { textDecorationLine: "underline" },
          ]}
        >
          {label}
        </Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, top: 0, alignItems: "center", justifyContent: "center" },
});
