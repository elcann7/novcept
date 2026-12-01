// the one pressable of the app. a finger gets an immediate shrink and a spring back,
// a mouse gets a hover tint and a pointer cursor, ios gets a light haptic where it helps.
// children may be a function of { hovered, pressed } for hover-only details (a play button on a card).
import { useState, type ReactNode } from "react";
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { duration, HAS_HOVER, pressScale, spring } from "./motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type Haptic = "select" | "light" | "medium" | "success";

export function haptic(kind: Haptic) {
  if (Platform.OS === "web") return;
  const run =
    kind === "select"
      ? Haptics.selectionAsync()
      : kind === "success"
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(kind === "medium" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}

export interface PressState {
  hovered: boolean;
  pressed: boolean;
}

type Props = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode | ((state: PressState) => ReactNode);
  /** how far it shrinks: "row", "tile", "button" or a number; 1 = no shrink */
  scale?: keyof typeof pressScale | number;
  /** background while hovered (pointer devices); omit for none */
  hoverColor?: string;
  /** background while not hovered, so the tint can blend from it */
  baseColor?: string;
  haptic?: Haptic;
};

export function Press({
  style,
  children,
  scale = "tile",
  hoverColor,
  baseColor = "transparent",
  haptic: hapticKind,
  onPressIn,
  onPressOut,
  onHoverIn,
  onHoverOut,
  onPress,
  disabled,
  ...rest
}: Props) {
  const target = typeof scale === "number" ? scale : pressScale[scale];
  const down = useSharedValue(1);
  const hover = useSharedValue(0);
  const [state, setState] = useState<PressState>({ hovered: false, pressed: false });
  const wantsState = typeof children === "function";

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: down.value }],
    ...(hoverColor ? { backgroundColor: interpolateColor(hover.value, [0, 1], [baseColor, hoverColor]) } : null),
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      onPress={(event) => {
        if (hapticKind) haptic(hapticKind);
        onPress?.(event);
      }}
      onPressIn={(event) => {
        down.value = withTiming(target, { duration: duration.instant });
        if (wantsState) setState((s) => ({ ...s, pressed: true }));
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        down.value = withSpring(1, spring.release);
        if (wantsState) setState((s) => ({ ...s, pressed: false }));
        onPressOut?.(event);
      }}
      onHoverIn={(event) => {
        if (HAS_HOVER) hover.value = withTiming(1, { duration: duration.instant });
        if (wantsState) setState((s) => ({ ...s, hovered: true }));
        onHoverIn?.(event);
      }}
      onHoverOut={(event) => {
        if (HAS_HOVER) hover.value = withTiming(0, { duration: duration.quick });
        if (wantsState) setState((s) => ({ ...s, hovered: false }));
        onHoverOut?.(event);
      }}
      style={[style, animated, HAS_HOVER && !disabled ? webPointer : null, disabled ? { opacity: 0.35 } : null]}
    >
      {typeof children === "function" ? children(state) : children}
    </AnimatedPressable>
  );
}

// react-native-web passes `cursor` through to css
const webPointer = { cursor: "pointer" } as unknown as ViewStyle;
