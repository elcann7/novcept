// pc building blocks shared by the shell, the library rail and the home page:
// icon buttons with a hover circle, tooltips, hover reveals, the heart with its pop,
// artist links, the play/pause morph and a drag slider. all web-only; the shell never mounts on a phone.
import { Fragment, createElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import type { IconProps, IconWeight } from "phosphor-react-native";
import type { ComponentType } from "react";
import { SpeakerHigh } from "phosphor-react-native/src/icons/SpeakerHigh";
import { SpeakerLow } from "phosphor-react-native/src/icons/SpeakerLow";
import { SpeakerSlash } from "phosphor-react-native/src/icons/SpeakerSlash";
import { router } from "expo-router";
import { Text } from "../Text";
import { AppIcon, type IconName } from "../icons";
import { Press } from "../Press";
import { faceFor } from "../fonts";
import { duration, easing, HAS_HOVER, spring } from "../motion";
import { colors, panel, type, whiteAlpha } from "../theme";
import { useLibrary } from "../../store/library";
import { useT } from "../../i18n";
import type { ArtistRef, Track } from "../../services/types";

export const CLEAR = whiteAlpha(0);
/** react-native-web passes this css property through */
const UNDERLINE_OFFSET = { textUnderlineOffset: 3 } as object;

// ---------------------------------------------------------------- icons

const SPEAKERS = { high: SpeakerHigh, low: SpeakerLow, slash: SpeakerSlash } as const;

/** a phosphor glyph that the app's name map doesn't carry */
export function ExtraIcon({
  glyph,
  size = 20,
  color = colors.white,
  weight = "regular",
}: {
  glyph: keyof typeof SPEAKERS;
  size?: number;
  color?: string;
  weight?: IconWeight;
}) {
  const Glyph = SPEAKERS[glyph] as ComponentType<IconProps>;
  return <Glyph size={size} color={color} weight={weight} />;
}

// ---------------------------------------------------------------- tooltip

/** a small label that appears after a short hover; drawn on document.body so no panel clips it */
export function Tip({
  label,
  side = "top",
  delay = 380,
  style,
  children,
}: {
  label?: string;
  side?: "top" | "bottom" | "right";
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const ref = useRef<any>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  if (!HAS_HOVER || !label) return <View style={style}>{children}</View>;

  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    setAt(null);
  };
  const show = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current as unknown as HTMLElement | null;
      if (!el?.getBoundingClientRect) return;
      const r = el.getBoundingClientRect();
      setAt(
        side === "top"
          ? { x: r.left + r.width / 2, y: r.top - 8 }
          : side === "bottom"
            ? { x: r.left + r.width / 2, y: r.bottom + 8 }
            : { x: r.right + 10, y: r.top + r.height / 2 },
      );
    }, delay);
  };
  const transform = side === "top" ? "translate(-50%,-100%)" : side === "bottom" ? "translateX(-50%)" : "translateY(-50%)";
  return (
    <View ref={ref} style={style} {...({ onMouseEnter: show, onMouseLeave: hide, onMouseDown: hide } as object)}>
      {children}
      {at && typeof document !== "undefined"
        ? createPortal(
            createElement(
              "div",
              {
                role: "tooltip",
                style: {
                  position: "fixed",
                  left: at.x,
                  top: at.y,
                  transform,
                  zIndex: 9999,
                  pointerEvents: "none",
                  whiteSpace: "nowrap",
                  padding: "6px 10px",
                  borderRadius: 6,
                  background: "#2a2a2a",
                  border: `1px solid ${whiteAlpha(0.1)}`,
                  color: colors.text,
                  fontFamily: `${faceFor(undefined, "600")}, sans-serif`,
                  fontSize: 12,
                  letterSpacing: 0.1,
                } satisfies CSSProperties,
              },
              label,
            ),
            document.body,
          )
        : null}
    </View>
  );
}

// ---------------------------------------------------------------- buttons

/** a round glyph button: a quiet circle behind it on hover, the glyph goes from secondary to white */
export function IconBtn({
  name,
  label,
  onPress,
  size = 36,
  glyph = 20,
  active,
  disabled,
  weight,
  tip = "top",
  idleColor = colors.secondary,
  children,
}: {
  name?: IconName;
  label: string;
  onPress?: () => void;
  size?: number;
  glyph?: number;
  active?: boolean;
  disabled?: boolean;
  weight?: IconWeight;
  tip?: "top" | "bottom" | "right" | "none";
  idleColor?: string;
  /** custom glyph, receives the hover state */
  children?: (hovered: boolean) => ReactNode;
}) {
  return (
    <Tip label={tip === "none" || disabled ? undefined : label} side={tip === "none" ? "top" : tip}>
      <Press
        onPress={onPress}
        disabled={disabled}
        accessibilityLabel={label}
        scale="button"
        hoverColor={whiteAlpha(0.1)}
        baseColor={CLEAR}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
      >
        {({ hovered }) =>
          children ? (
            children(hovered)
          ) : name ? (
            <AppIcon name={name} size={glyph} weight={weight} color={active || hovered ? colors.white : idleColor} />
          ) : null
        }
      </Press>
    </Tip>
  );
}

/** a small text pill: elevated at rest, a step lighter on hover, white when selected */
export function Chip({ label, on, onPress, height = 32 }: { label: string; on?: boolean; onPress: () => void; height?: number }) {
  return (
    <Press
      onPress={onPress}
      scale="button"
      hoverColor={on ? "#E6E6E6" : panel.elevatedHover}
      baseColor={on ? colors.white : panel.elevated}
      style={{ height, paddingHorizontal: 14, borderRadius: height / 2, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={[type.bodyStrong, { fontSize: 13, letterSpacing: 0, color: on ? colors.onAccent : colors.text }]}>{label}</Text>
    </Press>
  );
}

/** "Hamısını göstər": secondary, white with an underline on hover */
export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} scale={1}>
      {({ hovered }) => (
        <Text
          style={[
            type.caption,
            { fontWeight: "600", color: hovered ? colors.white : colors.secondary, textDecorationLine: hovered ? "underline" : "none" },
            UNDERLINE_OFFSET,
          ]}
        >
          {label}
        </Text>
      )}
    </Press>
  );
}

// ---------------------------------------------------------------- motion helpers

/** fades and rises in when `shown`; used for hover-reveal play buttons */
export function Reveal({ shown, rise = 8, style, children }: { shown: boolean; rise?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useSharedValue(shown ? 1 : 0);
  useEffect(() => {
    t.value = withTiming(shown ? 1 : 0, { duration: duration.quick, easing: easing.out });
  }, [shown, t]);
  const animated = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * rise }] }));
  return (
    <Animated.View pointerEvents={shown ? "auto" : "none"} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

/**
 * first appearance: a short rise (or a plain fade when rise = 0), staggered by index for the first few.
 * runs on mount only, and only animates opacity / transform: reanimated's layout `entering` pulls
 * the element out of the flow on web while it runs, which stacked whole sections on top of each other.
 */
export function Rise({ index = 0, rise = 10, style, children }: { index?: number; rise?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      Math.min(index, 8) * 35,
      withTiming(1, { duration: rise ? duration.slow : duration.base, easing: easing.out, reduceMotion: ReduceMotion.System }),
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const animated = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: (1 - t.value) * rise }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** lifts its content by `by` px while `lifted` */
export function Lift({ lifted, by = 2, style, children }: { lifted: boolean; by?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(lifted ? 1 : 0, { duration: duration.base, easing: easing.out });
  }, [lifted, t]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateY: -by * t.value }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** the round white play button (cards, hero): glyph optically centred */
export function PlayDisc({ size = 44, hovered, glyph }: { size?: number; hovered?: boolean; glyph?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: hovered ? "#E8E8E8" : colors.white,
        alignItems: "center",
        justifyContent: "center",
        paddingLeft: size * 0.04,
      }}
    >
      <AppIcon name="play" size={glyph ?? Math.round(size * 0.46)} color={colors.onAccent} />
    </View>
  );
}

/** play and pause glyphs cross-fade with a small scale, never a hard swap */
export function PlayPauseMorph({ playing, size = 20, color = colors.onAccent }: { playing: boolean; size?: number; color?: string }) {
  const t = useSharedValue(playing ? 1 : 0);
  useEffect(() => {
    t.value = withTiming(playing ? 1 : 0, { duration: duration.quick, easing: easing.out });
  }, [playing, t]);
  const pause = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ scale: 0.8 + 0.2 * t.value }] }));
  const play = useAnimatedStyle(() => ({ opacity: 1 - t.value, transform: [{ scale: 1 - 0.2 * t.value }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, play, { paddingLeft: size * 0.06 }]}>
        <AppIcon name="play" size={size} color={color} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, pause]}>
        <AppIcon name="pause" size={size} color={color} />
      </Animated.View>
    </View>
  );
}

/** the like heart: scales 1 -> 1.28 -> 1 and switches outline/fill at the peak. key it by track */
export function HeartButton({ track, size = 36, glyph = 20 }: { track: Track; size?: number; glyph?: number }) {
  const t = useT();
  const liked = useLibrary((s) => s.liked.some((t) => t.id === track.id));
  const [shown, setShown] = useState(liked);
  const pop = useSharedValue(1);
  useEffect(() => {
    if (liked === shown) return;
    pop.value = withSequence(withSpring(1.28, spring.pop), withSpring(1, spring.pop));
    const id = setTimeout(() => setShown(liked), 70);
    return () => clearTimeout(id);
  }, [liked]); // eslint-disable-line react-hooks/exhaustive-deps
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Tip label={liked ? t("common.unlike") : t("common.like")}>
      <Press
        onPress={() => useLibrary.getState().toggleLike(track)}
        haptic="success"
        scale="button"
        accessibilityLabel={liked ? t("common.unlike") : t("common.like")}
        hoverColor={whiteAlpha(0.1)}
        baseColor={CLEAR}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
      >
        {({ hovered }) => (
          <Animated.View style={animated}>
            <AppIcon name={shown ? "heart" : "heart-outline"} size={glyph} color={shown || hovered ? colors.white : colors.secondary} />
          </Animated.View>
        )}
      </Press>
    </Tip>
  );
}

/** artist names as links (underline on hover); names without an id are plain text */
export function ArtistLinks({ artists, style }: { artists: ArtistRef[]; style?: object }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0, overflow: "hidden" }}>
      {artists.map((artist, i) => (
        <Fragment key={`${artist.name}-${i}`}>
          {i > 0 ? <Text style={[type.caption, style]}>, </Text> : null}
          {artist.id ? (
            <Press
              scale={1}
              onPress={() => router.push(`/collection/artist/${encodeURIComponent(artist.id!)}`)}
              style={{ flexShrink: i === 0 ? 1 : 0, minWidth: 0 }}
            >
              {({ hovered }) => (
                <Text numberOfLines={1} style={[type.caption, style, hovered && { color: colors.white, textDecorationLine: "underline" }]}>
                  {artist.name}
                </Text>
              )}
            </Press>
          ) : (
            <Text numberOfLines={1} style={[type.caption, style, { flexShrink: i === 0 ? 1 : 0 }]}>
              {artist.name}
            </Text>
          )}
        </Fragment>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- slider

/**
 * the player bar's seek / volume bar. 3px at rest, 5px with a 12px knob while the pointer is over it
 * or dragging. plain dom (pointer capture, keyboard arrows); value in 0..max.
 */
export function DeskSlider({
  value,
  max,
  onScrub,
  onCommit,
  onActive,
  label,
  step,
  smooth,
  disabled,
}: {
  value: number;
  max: number;
  onScrub?: (value: number) => void;
  onCommit: (value: number) => void;
  /** pointer is dragging */
  onActive?: (active: boolean) => void;
  label: string;
  /** keyboard step in value units */
  step?: number;
  /** animate the fill between updates (playback position) */
  smooth?: boolean;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const ratioFrom = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };
  const ratio = drag ?? (max > 0 ? Math.max(0, Math.min(1, value / max)) : 0);
  const big = !disabled && (hover || drag !== null);
  const keyStep = step ?? max / 20;

  return createElement(
    "div",
    {
      role: "slider",
      tabIndex: disabled ? -1 : 0,
      "aria-label": label,
      "aria-valuemin": 0,
      "aria-valuemax": Math.round(max),
      "aria-valuenow": Math.round(ratio * max),
      onMouseEnter: () => setHover(true),
      onMouseLeave: () => setHover(false),
      onPointerDown: (e: PointerEvent & { currentTarget: HTMLElement; clientX: number; pointerId: number }) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = ratioFrom(e.clientX);
        setDrag(r);
        onActive?.(true);
        onScrub?.(r * max);
      },
      onPointerMove: (e: { clientX: number }) => {
        if (drag === null) return;
        const r = ratioFrom(e.clientX);
        setDrag(r);
        onScrub?.(r * max);
      },
      onPointerUp: (e: { clientX: number }) => {
        if (drag === null) return;
        const r = ratioFrom(e.clientX);
        setDrag(null);
        onActive?.(false);
        onCommit(r * max);
      },
      onPointerCancel: () => {
        setDrag(null);
        onActive?.(false);
      },
      onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        if (disabled) return;
        const dir = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        onCommit(Math.max(0, Math.min(max, value + dir * keyStep)));
      },
      style: {
        position: "relative",
        display: "flex",
        alignItems: "center",
        width: "100%",
        height: 20,
        cursor: disabled ? "default" : "pointer",
        touchAction: "none",
        userSelect: "none",
        borderRadius: 4,
      } satisfies CSSProperties,
    },
    createElement(
      "div",
      {
        ref: trackRef,
        style: {
          position: "relative",
          width: "100%",
          height: big ? 5 : 3,
          borderRadius: 3,
          background: whiteAlpha(0.18),
          transition: `height ${duration.quick}ms cubic-bezier(0.16,1,0.3,1)`,
        } satisfies CSSProperties,
      },
      createElement("div", {
        style: {
          height: "100%",
          width: `${ratio * 100}%`,
          borderRadius: 3,
          background: disabled ? whiteAlpha(0.3) : colors.white,
          transition: smooth && drag === null ? "width 260ms linear" : "none",
        } satisfies CSSProperties,
      }),
      createElement("div", {
        style: {
          position: "absolute",
          top: "50%",
          left: `${ratio * 100}%`,
          width: 12,
          height: 12,
          marginLeft: -6,
          marginTop: -6,
          borderRadius: 6,
          background: colors.white,
          opacity: big ? 1 : 0,
          transform: big ? "scale(1)" : "scale(0.5)",
          transition: `opacity ${duration.quick}ms, transform ${duration.quick}ms cubic-bezier(0.16,1,0.3,1)`,
          pointerEvents: "none",
        } satisfies CSSProperties,
      }),
    ),
  );
}
