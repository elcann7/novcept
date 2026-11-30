import { memo, useEffect, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Icon } from "./components";
import { colors, radius, space, whiteAlpha, fontSize } from "./theme";
import { EMIT_MS, useDragCallbacks } from "./useDragCallbacks";

const TICKS = 41;

interface TickProps {
  i: number;
  ratio: SharedValue<number>;
  min: number;
  max: number;
  step: number;
  neutral?: number;
}

// one tick: lights up on the ui thread while the pointer moves, no react render per pixel
const Tick = memo(function Tick({ i, ratio, min, max, step, neutral }: TickProps) {
  const major = i % 5 === 0;
  const neutralRatio = neutral !== undefined ? (neutral - min) / (max - min || 1) : null;
  const at = i / (TICKS - 1);
  const isNeutral = neutralRatio !== null && Math.abs(at - neutralRatio) < 0.5 / (TICKS - 1);
  const style = useAnimatedStyle(() => {
    const r = ratio.value;
    const value = min + r * (max - min);
    const changed = neutral !== undefined && Math.abs(value - neutral) > step / 2;
    const lit =
      neutralRatio === null ? at <= r : at >= Math.min(r, neutralRatio) && at <= Math.max(r, neutralRatio);
    const on = lit && (changed || neutralRatio === null) && value > min;
    return {
      backgroundColor: on ? colors.accent : isNeutral ? colors.text : whiteAlpha(major ? 0.35 : 0.22),
    };
  });
  return <Animated.View style={[styles.tick, major && styles.tickMajor, isNeutral && styles.tickNeutral, style]} />;
});

// a tick ruler with a pointer: drag anywhere on it, or step with − / +.
// the pointer and ticks follow the finger from a shared value (ui thread); the value reaches
// onChange at most every EMIT_MS and always once more on release
export function Ruler({
  value,
  min,
  max,
  step,
  dragStep,
  neutral,
  format,
  onChange,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  /** − / + buttons */
  step: number;
  /** finger on the ruler (finer than the buttons) */
  dragStep?: number;
  neutral?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const { emit, lock, unlock } = useDragCallbacks(onChange, onChange);
  const fine = dragStep ?? step;
  const width = useSharedValue(0);
  const ratio = useSharedValue((value - min) / (max - min || 1));
  const active = useSharedValue(false);
  const lastEmit = useSharedValue(0);

  useEffect(() => {
    if (!active.value) ratio.value = (value - min) / (max - min || 1);
  }, [value, min, max, active, ratio]);

  const snap = (raw: number, s = step) => {
    const snapped = Math.round(raw / s) * s;
    return Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
  };

  const gesture = useMemo(() => {
    // x on the ruler -> snapped value (ui thread)
    const valueAtX = (x: number) => {
      "worklet";
      const r = width.value ? Math.max(0, Math.min(1, x / width.value)) : 0;
      const raw = min + r * (max - min);
      const snapped = Math.round(raw / fine) * fine;
      return Math.max(min, Math.min(max, Math.round(snapped * 10000) / 10000));
    };
    const pan = Gesture.Pan()
      .enabled(!disabled)
      .activeOffsetX([-8, 8])
      .failOffsetY([-25, 25])
      .onBegin(() => {
        "worklet";
        active.value = true;
        scheduleOnRN(lock);
      })
      .onUpdate((e) => {
        "worklet";
        const v = valueAtX(e.x);
        ratio.value = (v - min) / (max - min || 1);
        const now = Date.now();
        if (now - lastEmit.value >= EMIT_MS) {
          lastEmit.value = now;
          scheduleOnRN(emit, v);
        }
      })
      .onEnd((e, success) => {
        "worklet";
        if (!success) return;
        const v = valueAtX(e.x);
        ratio.value = (v - min) / (max - min || 1);
        scheduleOnRN(emit, v);
      })
      .onFinalize(() => {
        "worklet";
        active.value = false;
        scheduleOnRN(unlock);
      });
    const tap = Gesture.Tap()
      .enabled(!disabled)
      .maxDistance(10)
      .onEnd((e, success) => {
        "worklet";
        if (!success) return;
        const v = valueAtX(e.x);
        ratio.value = (v - min) / (max - min || 1);
        scheduleOnRN(emit, v);
      });
    return Gesture.Race(pan, tap);
  }, [disabled, min, max, fine, emit, lock, unlock, width, ratio, active, lastEmit]);

  const changed = neutral !== undefined && Math.abs(value - neutral) > step / 2;
  const pointerStyle = useAnimatedStyle(() => ({ transform: [{ translateX: width.value * ratio.value - 6 }] }));

  return (
    <View style={[styles.root, disabled && { opacity: 0.35 }]} pointerEvents={disabled ? "none" : "auto"}>
      <GestureDetector gesture={gesture}>
        <View style={styles.ruler} onLayout={(event) => (width.value = event.nativeEvent.layout.width)}>
          <Animated.View style={[styles.pointer, pointerStyle]} />
          <View style={styles.ticks}>
            {Array.from({ length: TICKS }, (_, i) => (
              <Tick key={i} i={i} ratio={ratio} min={min} max={max} step={step} neutral={neutral} />
            ))}
          </View>
        </View>
      </GestureDetector>
      <View style={styles.stepper}>
        <Pressable onPress={() => onChange(snap(value - step))} style={styles.stepButton} hitSlop={6}>
          <Icon name="remove" size={20} />
        </Pressable>
        <Pressable onPress={() => neutral !== undefined && onChange(neutral)} style={styles.valuePill}>
          <Text style={[styles.value, changed && { color: colors.accent }]}>{format(value)}</Text>
        </Pressable>
        <Pressable onPress={() => onChange(snap(value + step))} style={styles.stepButton} hitSlop={6}>
          <Icon name="add" size={20} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space(3) },
  ruler: { height: 46, justifyContent: "flex-end" },
  pointer: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: colors.text,
  },
  ticks: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", height: 30 },
  tick: { width: 2, height: 12, borderRadius: 1, backgroundColor: whiteAlpha(0.22) },
  tickMajor: { height: 20, backgroundColor: whiteAlpha(0.35) },
  tickNeutral: { height: 28, width: 3, backgroundColor: colors.text },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepButton: {
    width: 44,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: whiteAlpha(0.08),
    alignItems: "center",
    justifyContent: "center",
  },
  valuePill: {
    minWidth: 96,
    height: 36,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    backgroundColor: whiteAlpha(0.08),
    alignItems: "center",
    justifyContent: "center",
  },
  value: { color: colors.text, fontSize: fontSize.md, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
