import { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./components";
import { colors, radius, space } from "./theme";

const TICKS = 41;

// a tick ruler with a pointer: drag anywhere on it, or step with − / +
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
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const startX = useRef(0);
  const live = useRef({ min, max, step, dragStep: dragStep ?? step, onChange });
  live.current = { min, max, step, dragStep: dragStep ?? step, onChange };

  const snap = (raw: number, s = live.current.step) => {
    const { min: lo, max: hi } = live.current;
    const snapped = Math.round(raw / s) * s;
    return Math.max(lo, Math.min(hi, Number(snapped.toFixed(4))));
  };
  const valueAt = (x: number) => {
    const { min: lo, max: hi } = live.current;
    const ratio = widthRef.current ? Math.max(0, Math.min(1, x / widthRef.current)) : 0;
    return snap(lo + ratio * (hi - lo), live.current.dragStep);
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 3,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        startX.current = event.nativeEvent.locationX;
        live.current.onChange(valueAt(startX.current));
      },
      onPanResponderMove: (_, g) => live.current.onChange(valueAt(startX.current + g.dx)),
    }),
  ).current;

  const ratio = (value - min) / (max - min || 1);
  const neutralRatio = neutral !== undefined ? (neutral - min) / (max - min || 1) : null;
  const changed = neutral !== undefined && Math.abs(value - neutral) > step / 2;

  return (
    <View style={[styles.root, disabled && { opacity: 0.35 }]} pointerEvents={disabled ? "none" : "auto"}>
      <View
        {...pan.panHandlers}
        style={styles.ruler}
        onLayout={(event) => {
          widthRef.current = event.nativeEvent.layout.width;
          setWidth(event.nativeEvent.layout.width);
        }}
      >
        <View style={[styles.pointer, { left: width * ratio - 6 }]} />
        <View style={styles.ticks}>
          {Array.from({ length: TICKS }, (_, i) => {
            const at = i / (TICKS - 1);
            const isNeutral = neutralRatio !== null && Math.abs(at - neutralRatio) < 0.5 / (TICKS - 1);
            const lit =
              neutralRatio === null
                ? at <= ratio
                : (at >= Math.min(ratio, neutralRatio) && at <= Math.max(ratio, neutralRatio));
            return (
              <View
                key={i}
                style={[
                  styles.tick,
                  i % 5 === 0 && styles.tickMajor,
                  isNeutral && styles.tickNeutral,
                  lit && (changed || neutralRatio === null) && value > min && { backgroundColor: colors.accent },
                ]}
              />
            );
          })}
        </View>
      </View>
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
  tick: { width: 2, height: 12, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.22)" },
  tickMajor: { height: 20, backgroundColor: "rgba(255,255,255,0.35)" },
  tickNeutral: { height: 28, width: 3, backgroundColor: colors.text },
  stepper: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  stepButton: {
    width: 44,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  valuePill: {
    minWidth: 96,
    height: 36,
    paddingHorizontal: space(4),
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  value: { color: colors.text, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
