import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { colors, whiteAlpha } from "./theme";
import { EMIT_MS, useDragCallbacks } from "./useDragCallbacks";

// a thin scrubber that grows while dragged (apple music style).
// the thumb is driven by a shared value on the ui thread; values reach js at most every EMIT_MS
// (onChange) and once on release (onCommit)
export function Slider({
  value,
  min = 0,
  max,
  onChange,
  onCommit,
  color = colors.text,
  track = whiteAlpha(0.22),
  height = 4,
  hoverColor,
  dragKnob,
}: {
  value: number;
  min?: number;
  max: number;
  onChange?: (value: number) => void;
  onCommit: (value: number) => void;
  color?: string;
  track?: string;
  height?: number;
  /** pc: the fill turns this colour and a knob shows while the pointer is over the bar */
  hoverColor?: string;
  /** phone: a knob shows under the finger while dragging */
  dragKnob?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const [hot, setHot] = useState(false);
  const { emit, commit, lock, unlock } = useDragCallbacks(onChange, onCommit);

  const width = useSharedValue(0);
  const ratio = useSharedValue(0);
  const active = useSharedValue(false);
  const grow = useSharedValue(0);
  const lastEmit = useSharedValue(0);

  // follow the playing position, but never while the finger is on the bar
  useEffect(() => {
    if (!active.value) ratio.value = max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0;
  }, [value, min, max, active, ratio]);

  const grows = !hoverColor;
  const gesture = useMemo(() => {
  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-25, 25])
    .onBegin(() => {
      "worklet";
      active.value = true;
      if (grows) grow.value = withTiming(1, { duration: 120 });
      scheduleOnRN(lock);
      scheduleOnRN(setHot, true);
    })
    .onUpdate((e) => {
      "worklet";
      const next = width.value > 0 ? Math.max(0, Math.min(1, e.x / width.value)) : 0;
      ratio.value = next;
      const now = Date.now();
      if (now - lastEmit.value >= EMIT_MS) {
        lastEmit.value = now;
        scheduleOnRN(emit, min + next * (max - min));
      }
    })
    .onEnd((e, success) => {
      "worklet";
      if (success) {
        const next = width.value > 0 ? Math.max(0, Math.min(1, e.x / width.value)) : 0;
        ratio.value = next;
        scheduleOnRN(commit, min + next * (max - min));
      }
    })
    .onFinalize(() => {
      "worklet";
      active.value = false;
      grow.value = withTiming(0, { duration: 160 });
      scheduleOnRN(unlock);
      scheduleOnRN(setHot, false);
    });

  // a tap seeks straight to that spot
  const tap = Gesture.Tap()
    .maxDistance(10)
    .onEnd((e, success) => {
      "worklet";
      if (!success || width.value <= 0) return;
      const next = Math.max(0, Math.min(1, e.x / width.value));
      ratio.value = next;
      scheduleOnRN(emit, min + next * (max - min));
      scheduleOnRN(commit, min + next * (max - min));
    });

  return Gesture.Race(pan, tap);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [min, max, grows, emit, commit, lock, unlock]);

  const trackStyle = useAnimatedStyle(() => {
    const h = height + (grows ? height * grow.value : 0);
    return { height: h, borderRadius: h };
  });
  const fillStyle = useAnimatedStyle(() => ({ width: width.value * ratio.value }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.max(0, Math.min(width.value - 12, width.value * ratio.value - 6)) }],
  }));
  const showKnob = (Boolean(hoverColor) && (hover || hot)) || (Boolean(dragKnob) && hot);

  return (
    <GestureDetector gesture={gesture}>
      <View
        onLayout={(event: LayoutChangeEvent) => {
          width.value = event.nativeEvent.layout.width;
        }}
        style={styles.hit}
        {...(hoverColor ? ({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object) : null)}
      >
        <Animated.View style={[styles.track, { backgroundColor: track }, trackStyle]}>
          <Animated.View style={[styles.fill, { backgroundColor: showKnob ? hoverColor : color }, fillStyle]} />
        </Animated.View>
        {showKnob ? <Animated.View pointerEvents="none" style={[styles.knob, knobStyle]} /> : null}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  hit: { height: 28, justifyContent: "center" },
  track: { width: "100%", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 99 },
  knob: { position: "absolute", left: 0, top: 8, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.white },
});
