import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { BlurView } from "expo-blur";
import { colors } from "./theme";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";

const liquid = (() => {
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
})();

// ios 26 liquid glass where the system has it, a frosted blur everywhere else
export function Glass({
  children,
  style,
  interactive,
  tint,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  tint?: string;
}) {
  if (liquid)
    return (
      <GlassView glassEffectStyle="regular" isInteractive={interactive} tintColor={tint} colorScheme="dark" style={style}>
        {children}
      </GlassView>
    );
  return (
    <View style={[style, styles.clip]}>
      <BlurView intensity={50} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint ?? colors.scrim }]} />
      {children}
    </View>
  );
}

export const hasLiquidGlass = liquid;

const styles = StyleSheet.create({
  clip: { overflow: "hidden" },
});
