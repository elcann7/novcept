import { useEffect, useMemo } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { colors, whiteAlpha } from "./theme";
import { EMIT_MS, useDragCallbacks } from "./useDragCallbacks";
import { haptic } from "./Press";

const detent = () => haptic("select");

const KNOB = 20;

// the one horizontal control of the effects sheet: a thin track, a round knob, a small mark where
// the neutral value is. horizontal pans only (the sheet's own swipe is vertical, and the lock keeps
// it still while the knob is held); a tap jumps there. the knob follows the finger on the ui thread,
// the value reaches onChange at most every EMIT_MS and once more on release
export function EffectSlider({
  value,
  min,
  max,
  step,
  neutral,
  disabled,
  label,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  /** snapping while dragging */
  step: number;
  /** the value of "no effect": marked on the track, the fill grows out from it */
  neutral?: number;
  disabled?: boolean;
  label: string;
  onChange: (value: number) => void;
}) {
  const { emit, lock, unlock } = useDragCallbacks(onChange, onChange);
  const width = useSharedValue(0);
  const ratio = useSharedValue((value - min) / (max - min || 1));
  const active = useSharedValue(false);
  const lastEmit = useSharedValue(0);
  const lastValue = useSharedValue(value);
  const origin = neutral === undefined ? 0 : (neutral - min) / (max - min || 1);

  useEffect(() => {
    if (!active.value) ratio.value = withTiming((value - min) / (max - min || 1), { duration: 90 });
  }, [value, min, max, active, ratio]);

  const gesture = useMemo(() => {
    const valueAtX = (x: number) => {
      "worklet";
      const r = width.value ? Math.max(0, Math.min(1, (x - KNOB / 2) / (width.value - KNOB))) : 0;
      const snapped = Math.round((min + r * (max - min)) / step) * step;
      return Math.max(min, Math.min(max, Math.round(snapped * 10000) / 10000));
    };
    const pan = Gesture.Pan()
      .enabled(!disabled)
      .activeOffsetX([-6, 6])
      .failOffsetY([-24, 24])
      .onBegin(() => {
        "worklet";
        active.value = true;
        scheduleOnRN(lock);
      })
      .onUpdate((e) => {
        "worklet";
        const v = valueAtX(e.x);
        ratio.value = (v - min) / (max - min || 1);
        // crossing the neutral value (x1.00, 0 tone) clicks
        if (neutral !== undefined && v === neutral && lastValue.value !== neutral) scheduleOnRN(detent);
        lastValue.value = v;
        const now = Date.now();
        if (now - lastEmit.value >= EMIT_MS) {
          lastEmit.value = now;
          scheduleOnRN(emit, v);
        }
      })
      .onEnd((e, success) => {
        "worklet";
        if (success) scheduleOnRN(emit, valueAtX(e.x));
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
        ratio.value = withTiming((v - min) / (max - min || 1), { duration: 90 });
        scheduleOnRN(emit, v);
      });
    return Gesture.Race(pan, tap);
  }, [disabled, min, max, step, neutral, emit, lock, unlock, width, ratio, active, lastEmit, lastValue]);

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: ratio.value * (width.value - KNOB) }] }));
  const fillStyle = useAnimatedStyle(() => {
    const span = width.value - KNOB;
    const a = KNOB / 2 + Math.min(origin, ratio.value) * span;
    const b = KNOB / 2 + Math.max(origin, ratio.value) * span;
    return { left: a, width: b - a };
  });

  const bump = (dir: 1 | -1) => onChange(Math.max(min, Math.min(max, Math.round((value + dir * step) * 10000) / 10000)));

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[styles.hit, disabled && { opacity: 0.4 }]}
        onLayout={(event: LayoutChangeEvent) => (width.value = event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => bump(event.nativeEvent.actionName === "increment" ? 1 : -1)}
      >
        <View style={styles.track}>
          {neutral !== undefined ? <View style={[styles.mark, { left: `${origin * 100}%` }]} /> : null}
        </View>
        <Animated.View style={[styles.fill, fillStyle]} />
        <Animated.View style={[styles.knob, knobStyle]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hit: { height: 38, justifyContent: "center" },
  track: { position: "absolute", left: KNOB / 2, right: KNOB / 2, height: 4, borderRadius: 2, backgroundColor: whiteAlpha(0.14) },
  mark: { position: "absolute", top: -4, width: 2, height: 12, marginLeft: -1, borderRadius: 1, backgroundColor: whiteAlpha(0.35) },
  fill: { position: "absolute", height: 4, borderRadius: 2, backgroundColor: colors.text },
  knob: { position: "absolute", left: 0, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.text, borderWidth: 3, borderColor: colors.surface },
});
