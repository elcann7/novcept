import { useRef } from "react";
import { PanResponder, StyleSheet, Text, View } from "react-native";
import { colors, whiteAlpha, fontSize } from "./theme";

const HEIGHT = 132;
const RANGE = 12;

const label = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : String(hz));

// one vertical equalizer band: drag the knob up / down, -12 ... +12 dB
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
  const startY = useRef(0);
  const live = useRef(onChange);
  live.current = onChange;

  const gainAt = (y: number) => {
    const ratio = Math.max(0, Math.min(1, y / HEIGHT));
    return Math.round((RANGE - ratio * RANGE * 2) * 2) / 2;
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        startY.current = event.nativeEvent.locationY;
        live.current(gainAt(startY.current));
      },
      onPanResponderMove: (_, g) => live.current(gainAt(startY.current + g.dy)),
    }),
  ).current;

  const top = ((RANGE - gain) / (RANGE * 2)) * HEIGHT;
  const center = HEIGHT / 2;

  return (
    <View style={[styles.root, disabled && { opacity: 0.35 }]} pointerEvents={disabled ? "none" : "auto"}>
      <Text style={styles.value}>{gain > 0 ? `+${gain}` : gain}</Text>
      <View {...pan.panHandlers} style={styles.hit}>
        <View style={styles.track} />
        <View
          style={[
            styles.fill,
            { top: Math.min(top, center), height: Math.abs(top - center) },
          ]}
        />
        <View style={[styles.knob, { top: top - 8 }]} />
      </View>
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
  knob: {
    position: "absolute",
    width: 18,
    height: 16,
    borderRadius: 5,
    backgroundColor: colors.text,
  },
  freq: { color: colors.tertiary, fontSize: fontSize.nano, marginTop: 6, fontWeight: "600" },
});
