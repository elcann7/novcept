import { useEffect, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { colors, whiteAlpha, fontSize } from "./theme";
import { EMIT_MS, useDragCallbacks } from "./useDragCallbacks";

const HEIGHT = 132;
const RANGE = 12;

const label = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : String(hz));

// one vertical equalizer band: drag the knob up / down, -12 ... +12 dB.
// the knob follows the finger on the ui thread; the gain reaches onChange at most every EMIT_MS
// and always once more on release
export function EqBand({
  frequency,
  gain,
  disabled,
  onChange,
}: {
  frequency: number;
  gain: number;
  disabled?: boolean;
  onChange: (gain: number) => void;
}) {
  const { emit, lock, unlock } = useDragCallbacks(onChange, onChange);
  const shown = useSharedValue(gain);
  const active = useSharedValue(false);
  const lastEmit = useSharedValue(0);

  useEffect(() => {
    if (!active.value) shown.value = gain;
  }, [gain, active, shown]);

  const gesture = useMemo(() => {
    const gainAt = (y: number) => {
      "worklet";
      const r = Math.max(0, Math.min(1, y / HEIGHT));
      return Math.round((RANGE - r * RANGE * 2) * 2) / 2;
    };
    // a band is a vertical slider: the finger travels up/down, so the sheet's own vertical swipe is
    // the competitor here; the lock (below) and the immediate activation keep it off the band
    const pan = Gesture.Pan()
      .enabled(!disabled)
      .minDistance(0)
      .onBegin((e) => {
        "worklet";
        active.value = true;
        scheduleOnRN(lock);
        shown.value = gainAt(e.y);
        lastEmit.value = Date.now();
        scheduleOnRN(emit, shown.value);
      })
      .onUpdate((e) => {
        "worklet";
        const g = gainAt(e.y);
        shown.value = g;
        const now = Date.now();
        if (now - lastEmit.value >= EMIT_MS) {
          lastEmit.value = now;
          scheduleOnRN(emit, g);
        }
      })
      .onEnd((e) => {
        "worklet";
        scheduleOnRN(emit, gainAt(e.y));
      })
      .onFinalize(() => {
        "worklet";
        active.value = false;
        scheduleOnRN(unlock);
      });
    return pan;
  }, [disabled, emit, lock, unlock, active, shown, lastEmit]);

  const knobStyle = useAnimatedStyle(() => ({ top: ((RANGE - shown.value) / (RANGE * 2)) * HEIGHT - 8 }));
  const fillStyle = useAnimatedStyle(() => {
    const top = ((RANGE - shown.value) / (RANGE * 2)) * HEIGHT;
    const center = HEIGHT / 2;
    return { top: Math.min(top, center), height: Math.abs(top - center) };
  });

  return (
    <View style={[styles.root, disabled && { opacity: 0.35 }]} pointerEvents={disabled ? "none" : "auto"}>
      <Text style={styles.value}>{gain > 0 ? `+${gain}` : gain}</Text>
      <GestureDetector gesture={gesture}>
        <View style={styles.hit}>
          <View style={styles.track} />
          <Animated.View style={[styles.fill, fillStyle]} />
          <Animated.View style={[styles.knob, knobStyle]} />
        </View>
      </GestureDetector>
      <Text style={styles.freq}>{label(frequency)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: "center", flex: 1 },
  value: { color: colors.secondary, fontSize: fontSize.nano, fontWeight: "700", marginBottom: 6, fontVariant: ["tabular-nums"] },
  hit: { width: 28, height: HEIGHT, alignItems: "center" },
  track: { position: "absolute", top: 0, bottom: 0, width: 4, borderRadius: 2, backgroundColor: whiteAlpha(0.12) },
  fill: { position: "absolute", width: 4, borderRadius: 2, backgroundColor: colors.accent },
  knob: { position: "absolute", width: 18, height: 16, borderRadius: 5, backgroundColor: colors.text },
  freq: { color: colors.tertiary, fontSize: fontSize.nano, marginTop: 6, fontWeight: "600" },
});
