import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import * as Haptics from "expo-haptics";
import Svg, { Path, Rect } from "react-native-svg";
import { ChevronLeft, Music2 } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { SURFACES, type SurfacePalette } from "../theme/tokens";
import { PixelMosaicBackdrop } from "./PixelMosaicBackdrop";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function usePalette(): SurfacePalette {
  const surface = useAppStore((s) => s.themeSurface);
  return SURFACES[surface] || SURFACES.obsidian;
}

let _liquidGlassSupported: boolean | null = null;
export function supportsLiquidGlass(): boolean {
  if (_liquidGlassSupported !== null) return _liquidGlassSupported;
  try {
    _liquidGlassSupported =
      Platform.OS === "ios" && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  } catch {
    _liquidGlassSupported = false;
  }
  return _liquidGlassSupported;
}

/**
 * Native iOS 26 Liquid Glass container (`expo-glass-effect`) with graceful BlurView fallback
 * on older iOS / Web. Interactive refraction responds directly to touch!
 */
export function LiquidGlass({
  children,
  style,
  glassStyle = "regular",
  interactive = false,
  tintColor = "rgba(18, 18, 22, 0.35)",
  intensity = 60,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  glassStyle?: "clear" | "regular";
  interactive?: boolean;
  tintColor?: string;
  intensity?: number;
}) {
  if (supportsLiquidGlass()) {
    return (
      <GlassView
        glassEffectStyle={glassStyle}
        isInteractive={interactive}
        colorScheme="dark"
        tintColor={tintColor}
        style={style}
      >
        {children}
      </GlassView>
    );
  }

  return (
    <BlurView
      intensity={intensity}
      tint="systemChromeMaterialDark"
      style={[
        {
          overflow: "hidden",
          backgroundColor: "rgba(18, 18, 22, 0.72)",
          borderWidth: 1,
          borderColor: "rgba(255, 255, 255, 0.14)",
        },
        style,
      ]}
    >
      {children}
    </BlurView>
  );
}

/**
 * Tactile spring button — crisp native-driver scale micro-interaction on a SINGLE AnimatedPressable.
 * Because `style` and `transform` live on the same view, `flex: 1`, `width: "48%"`, and layout props
 * NEVER collapse or clip children.
 */
export function SpringPressable({
  children,
  onPress,
  onLongPress,
  disabled,
  scaleTo = 0.96,
  haptic = false,
  style,
  hitSlop,
}: {
  children: React.ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: (e: GestureResponderEvent) => void;
  disabled?: boolean;
  scaleTo?: number;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const pressIn = () => {
    Animated.spring(scale, {
      toValue: scaleTo,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const pressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 34,
      bounciness: 6,
    }).start();
  };

  return (
    <AnimatedPressable
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={pressIn}
      onPressOut={pressOut}
      onPress={(e) => {
        if (haptic) void Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      onLongPress={(e) => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onLongPress?.(e);
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** Smooth native entrance transition when switching screens or tabs. */
export function ScreenEntrance({ routeKey, children }: { routeKey: string; children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(8)).current;

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(8);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 190, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, speed: 28, bounciness: 3, useNativeDriver: true }),
    ]).start();
  }, [routeKey, opacity, translateY]);

  return <Animated.View style={{ flex: 1, opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

/** Animated pulsing 3-bar now-playing equalizer. */
export function PulsingEqBars({ color = "#F5F5F7" }: { color?: string }) {
  const b1 = useRef(new Animated.Value(0.35)).current;
  const b2 = useRef(new Animated.Value(0.9)).current;
  const b3 = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const pulse = (val: Animated.Value, d1: number, d2: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: 1, duration: d1, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.25, duration: d2, useNativeDriver: true }),
        ]),
      );
    const a1 = pulse(b1, 340, 290);
    const a2 = pulse(b2, 260, 360);
    const a3 = pulse(b3, 390, 250);
    a1.start();
    a2.start();
    a3.start();
    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [b1, b2, b3]);

  return (
    <View style={styles.eqWrap}>
      {[b1, b2, b3].map((v, i) => (
        <Animated.View
          key={i}
          style={[styles.eqBar, { backgroundColor: color, transform: [{ scaleY: v }] }]}
        />
      ))}
    </View>
  );
}

/** Novcept squircle monogram — exact vector from Novcept-PC/src/components/NovceptLogo.tsx */
export function NovceptLogo({ size = 26, color = "#F5F5F7" }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Rect x="1.5" y="1.5" width="29" height="29" rx="9" stroke={color} strokeOpacity={0.26} strokeWidth={1.5} />
      <Path
        d="M10.5 22V10l11 12V10"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Artwork({
  uri,
  size,
  radius = 8,
  iconSize = 20,
  transition = 180,
  style,
}: {
  uri?: string | null;
  size?: number;
  radius?: number;
  iconSize?: number;
  transition?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const [failed, setFailed] = useState(false);
  const p = usePalette();
  const dim: ViewStyle = size ? { width: size, height: size } : {};

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (!uri || failed) {
    return (
      <View
        style={[
          dim,
          {
            borderRadius: radius,
            backgroundColor: p.elevated,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          },
          style,
        ]}
      >
        <Music2 size={iconSize} color={p.text3} strokeWidth={1.6} />
      </View>
    );
  }

  return (
    <View style={[dim, { borderRadius: radius, overflow: "hidden", backgroundColor: p.elevated }, style]}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={transition}
        onError={() => setFailed(true)}
      />
    </View>
  );
}

export function useFeaturedArtwork(): string {
  const current = useAppStore((s) => s.queue[s.queueIndex]);
  const recent0 = useAppStore((s) => s.recent[0]);
  const liked0 = useAppStore((s) => s.liked[0]);
  const top0 = useAppStore((s) => s.catalog?.topTracks?.[0]);
  return current?.artwork || recent0?.artwork || liked0?.artwork || top0?.artwork || "";
}

/**
 * Upper-screen blurred pixel-mosaic atmospheric backdrop fading seamlessly into Quiet Obsidian.
 */
export function AmbientBackdrop() {
  return <PixelMosaicBackdrop variant="screen" />;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const p = usePalette();
  return (
    <View style={styles.sectionHeader}>
      <Text numberOfLines={1} style={[styles.sectionTitle, { color: p.text }]}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <SpringPressable onPress={onAction} hitSlop={10} haptic>
          <Text style={[styles.sectionAction, { color: p.text2 }]}>{actionLabel}</Text>
        </SpringPressable>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  const p = usePalette();
  return (
    <SpringPressable
      onPress={onPress}
      haptic
      scaleTo={0.94}
      style={[
        styles.chip,
        {
          backgroundColor: active ? p.accent : "rgba(255,255,255,0.13)",
          borderWidth: 1,
          borderColor: active ? p.accent : "rgba(255,255,255,0.08)",
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? p.ink : p.text }]}>{label}</Text>
    </SpringPressable>
  );
}

export function ScreenBackHeader({
  title,
  right,
}: {
  title?: string;
  right?: React.ReactNode;
}) {
  const goBack = useAppStore((s) => s.goBack);
  const p = usePalette();
  return (
    <View style={styles.backHeader}>
      <SpringPressable onPress={goBack} hitSlop={10} haptic>
        <LiquidGlass interactive style={styles.backBtn}>
          <ChevronLeft size={20} color={p.text} />
        </LiquidGlass>
      </SpringPressable>
      {title ? (
        <Text numberOfLines={1} style={[styles.backTitle, { color: p.text }]}>
          {title}
        </Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      {right ? <View style={styles.backRight}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  eqWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2.5,
    height: 14,
  },
  eqBar: {
    width: 2.5,
    height: 14,
    borderRadius: 1.5,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 21,
    fontWeight: "800",
    letterSpacing: -0.4,
    flex: 1,
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: "600",
  },
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  backHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  backTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  backRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
});
