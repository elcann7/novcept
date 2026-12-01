import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Text } from "./Text";
import * as Haptics from "expo-haptics";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Line, Path } from "react-native-svg";
import { colors, fontSize, whiteAlpha } from "./theme";
import { EMIT_MS, useDragCallbacks } from "./useDragCallbacks";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const RANGE = 12;
/** the plot: room for the dB labels on the left, a little air above, below and on the right */
const LEFT = 30;
const RIGHT = 16;
const TOP = 12;
const HEIGHT = 168;
const BOTTOM = 8;
const HANDLE = 14;
/** a touch this close (px) to a handle holds it without a jump; farther away the handle jumps under the finger */
const GRAB = 34;

const label = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : String(hz));
const signed = (gain: number) => (gain > 0 ? `+${gain}` : gain < 0 ? `−${Math.abs(gain)}` : "0");

/** a smooth curve through the points that never overshoots them (Fritsch-Carlson monotone cubic) */
function curveOf(xs: number[], ys: number[]): string {
  "worklet";
  const n = xs.length;
  const d: number[] = [];
  for (let k = 0; k < n - 1; k++) d.push((ys[k + 1]! - ys[k]!) / (xs[k + 1]! - xs[k]!));
  const m: number[] = [d[0]!];
  for (let k = 1; k < n - 1; k++) m.push(d[k - 1]! * d[k]! <= 0 ? 0 : (d[k - 1]! + d[k]!) / 2);
  m.push(d[n - 2]!);
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) {
      m[k] = 0;
      m[k + 1] = 0;
      continue;
    }
    const a = m[k]! / d[k]!;
    const b = m[k + 1]! / d[k]!;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[k] = t * a * d[k]!;
      m[k + 1] = t * b * d[k]!;
    }
  }
  let path = `M${xs[0]!.toFixed(2)} ${ys[0]!.toFixed(2)}`;
  for (let k = 0; k < n - 1; k++) {
    const h = (xs[k + 1]! - xs[k]!) / 3;
    path += `C${(xs[k]! + h).toFixed(2)} ${(ys[k]! + m[k]! * h).toFixed(2)} ${(xs[k + 1]! - h).toFixed(2)} ${(ys[k + 1]! - m[k + 1]! * h).toFixed(2)} ${xs[k + 1]!.toFixed(2)} ${ys[k + 1]!.toFixed(2)}`;
  }
  return path;
}

// a frequency-response curve editor. one smooth curve runs through the band gains; a finger
// anywhere near a band grabs its handle and drags it up / down (-12 ... +12 dB). the curve and the
// handles follow the finger on the ui thread; the gains reach onChange at most every EMIT_MS and
// always once more on release. the sheet this lives in must not move while a handle is held:
// the lock is taken on touch-down (before the pan activates) and dropped when the touch ends.
export function EqCurve({
  bands,
  gains,
  disabled,
  onChange,
}: {
  bands: number[];
  gains: number[];
  disabled?: boolean;
  onChange: (gains: number[]) => void;
}) {
  const count = bands.length;
  const { emit, lock, unlock } = useDragCallbacks(onChange, onChange);
  const [width, setWidth] = useState(0);
  const [hot, setHot] = useState(0);
  const step = width > 0 ? (width - LEFT - RIGHT) / (count - 1) : 0;

  const shown = useSharedValue<number[]>(gains);
  const active = useSharedValue(false);
  const which = useSharedValue(0);
  const grab = useSharedValue(0);
  const lastEmit = useSharedValue(0);
  const lit = useSharedValue(0);

  useEffect(() => {
    if (!active.value) shown.value = gains;
  }, [gains, active, shown]);

  const tick = useMemo(() => () => void Haptics.selectionAsync().catch(() => undefined), []);

  const gesture = useMemo(() => {
    const yOf = (gain: number) => {
      "worklet";
      return TOP + ((RANGE - gain) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM);
    };
    const gainAt = (y: number) => {
      "worklet";
      const r = Math.max(0, Math.min(1, (y - TOP) / (HEIGHT - TOP - BOTTOM)));
      const raw = Math.round((RANGE - r * RANGE * 2) * 2) / 2;
      // zero is magnetic: the flat line is easy to come back to
      return Math.abs(raw) < 0.75 ? 0 : raw;
    };
    const apply = (gain: number) => {
      "worklet";
      const i = which.value;
      const before = shown.value[i]!;
      if (gain === before) return;
      const next = shown.value.slice();
      next[i] = gain;
      shown.value = next;
      if (gain === 0) scheduleOnRN(tick);
      const now = Date.now();
      if (now - lastEmit.value >= EMIT_MS) {
        lastEmit.value = now;
        scheduleOnRN(emit, next);
      }
    };
    return Gesture.Pan()
      .enabled(!disabled)
      .minDistance(0)
      .shouldCancelWhenOutside(false)
      .onBegin((e) => {
        "worklet";
        active.value = true;
        scheduleOnRN(lock);
        const i = Math.max(0, Math.min(count - 1, Math.round((e.x - LEFT) / (step || 1))));
        which.value = i;
        scheduleOnRN(setHot, i);
        lit.value = withTiming(1, { duration: 110 });
        const handleY = yOf(shown.value[i]!);
        if (Math.abs(e.y - handleY) <= GRAB) grab.value = handleY - e.y;
        else {
          grab.value = 0;
          apply(gainAt(e.y));
        }
      })
      .onUpdate((e) => {
        "worklet";
        apply(gainAt(e.y + grab.value));
      })
      .onEnd(() => {
        "worklet";
        scheduleOnRN(emit, shown.value.slice());
      })
      .onFinalize(() => {
        "worklet";
        active.value = false;
        lit.value = withTiming(0, { duration: 160 });
        scheduleOnRN(unlock);
      });
  }, [disabled, count, step, emit, lock, unlock, tick, active, which, grab, lastEmit, lit, shown]);

  const xs = useMemo(() => bands.map((_, i) => LEFT + i * step), [bands, step]);
  const zeroY = TOP + (HEIGHT - TOP - BOTTOM) / 2;

  const lineProps = useAnimatedProps(() => {
    const ys = shown.value.map((g) => TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM));
    return { d: step > 0 ? curveOf(xs, ys) : "" };
  });
  // the area between the curve and the 0 dB line
  const areaProps = useAnimatedProps(() => {
    const ys = shown.value.map((g) => TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM));
    return { d: step > 0 ? `${curveOf(xs, ys)}L${xs[count - 1]!.toFixed(2)} ${zeroY}L${xs[0]!.toFixed(2)} ${zeroY}Z` : "" };
  });

  const bubbleStyle = useAnimatedStyle(() => {
    const g = shown.value[which.value] ?? 0;
    const y = TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM);
    return {
      opacity: lit.value,
      // above the handle, or below it when there is no room above
      transform: [{ translateX: LEFT + which.value * step - 26 }, { translateY: y >= 46 ? y - 46 : y + 18 }],
    };
  });

  return (
    <View style={[styles.root, disabled && { opacity: 0.4 }]} pointerEvents={disabled ? "none" : "auto"}>
      <GestureDetector gesture={gesture}>
        <View style={styles.plot} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 ? (
            <>
              <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill} pointerEvents="none">
                {[-RANGE / 2, RANGE / 2, -RANGE, RANGE].map((g) => (
                  <Line
                    key={g}
                    x1={LEFT}
                    x2={width - RIGHT}
                    y1={TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM)}
                    y2={TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM)}
                    stroke={whiteAlpha(0.06)}
                    strokeWidth={1}
                  />
                ))}
                {xs.map((x, i) => (
                  <Line key={bands[i]} x1={x} x2={x} y1={TOP} y2={HEIGHT - BOTTOM} stroke={whiteAlpha(i % 2 === 0 ? 0.06 : 0.03)} strokeWidth={1} />
                ))}
                <Line x1={LEFT} x2={width - RIGHT} y1={zeroY} y2={zeroY} stroke={whiteAlpha(0.22)} strokeWidth={1} />
                <AnimatedPath animatedProps={areaProps} fill={whiteAlpha(0.07)} />
                <AnimatedPath animatedProps={lineProps} fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              {[RANGE, 0, -RANGE].map((g) => (
                <Text
                  key={g}
                  style={[styles.dB, { top: TOP + ((RANGE - g) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM) - 7 }]}
                  pointerEvents="none"
                >
                  {signed(g)}
                </Text>
              ))}
              {bands.map((_, i) => (
                <Handle key={i} i={i} x={xs[i]!} shown={shown} which={which} lit={lit} />
              ))}
              <Animated.View style={[styles.bubble, bubbleStyle]} pointerEvents="none">
                <Text style={styles.bubbleText}>{signed(gains[hot] ?? 0)} dB</Text>
              </Animated.View>
            </>
          ) : null}
        </View>
      </GestureDetector>
      <View style={styles.freqs}>
        {width > 0
          ? bands.map((hz, i) =>
              i % 2 === 0 || i === count - 1 ? (
                <Text key={hz} style={[styles.freq, { left: xs[i]! - 20 }]}>
                  {label(hz)}
                </Text>
              ) : null,
            )
          : null}
      </View>
    </View>
  );
}

function Handle({ i, x, shown, which, lit }: { i: number; x: number; shown: SharedValue<number[]>; which: SharedValue<number>; lit: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const y = TOP + ((RANGE - (shown.value[i] ?? 0)) / (RANGE * 2)) * (HEIGHT - TOP - BOTTOM);
    const held = lit.value > 0 && which.value === i ? 1 : 0;
    return { transform: [{ translateX: x - HANDLE / 2 }, { translateY: y - HANDLE / 2 }, { scale: 1 + 0.28 * held * lit.value }] };
  });
  return <Animated.View style={[styles.handle, style]} pointerEvents="none" />;
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  plot: { height: HEIGHT },
  dB: { position: "absolute", left: 0, width: LEFT - 8, textAlign: "right", color: colors.tertiary, fontSize: fontSize.nano, fontVariant: ["tabular-nums"] },
  handle: {
    position: "absolute",
    left: 0,
    top: 0,
    width: HANDLE,
    height: HANDLE,
    borderRadius: HANDLE / 2,
    backgroundColor: colors.text,
  },
  bubble: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 52,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  bubbleText: { color: colors.onAccent, fontSize: fontSize.micro, fontWeight: "700", fontVariant: ["tabular-nums"] },
  freqs: { height: 16 },
  freq: { position: "absolute", top: 0, width: 40, textAlign: "center", color: colors.tertiary, fontSize: fontSize.caption, fontWeight: "600" },
});
