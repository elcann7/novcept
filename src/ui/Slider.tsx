import { useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { colors, whiteAlpha } from "./theme";

// a thin scrubber that grows while dragged (apple music style)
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
}) {
  const [hover, setHover] = useState(false);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState<number | null>(null);
  const widthRef = useRef(0);
  const startRef = useRef(0);
  const live = useRef({ min, max, onChange, onCommit });
  live.current = { min, max, onChange, onCommit };

  const valueAt = (x: number) => {
    const { min: lo, max: hi } = live.current;
    const ratio = widthRef.current > 0 ? Math.max(0, Math.min(1, x / widthRef.current)) : 0;
    return lo + ratio * (hi - lo);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        startRef.current = event.nativeEvent.locationX;
        const next = valueAt(startRef.current);
        setDragging(next);
        live.current.onChange?.(next);
      },
      onPanResponderMove: (_, gesture) => {
        const next = valueAt(startRef.current + gesture.dx);
        setDragging(next);
        live.current.onChange?.(next);
      },
      onPanResponderRelease: (_, gesture) => {
        const next = valueAt(startRef.current + gesture.dx);
        setDragging(null);
        live.current.onCommit(next);
      },
      onPanResponderTerminate: () => setDragging(null),
    }),
  ).current;

  const shown = dragging ?? value;
  const ratio = max > min ? Math.max(0, Math.min(1, (shown - min) / (max - min))) : 0;
  const barHeight = dragging !== null && !hoverColor ? height * 2 : height;
  const hot = Boolean(hoverColor) && (hover || dragging !== null);

  return (
    <View
      {...responder.panHandlers}
      onLayout={(event: LayoutChangeEvent) => {
        widthRef.current = event.nativeEvent.layout.width;
        setWidth(event.nativeEvent.layout.width);
      }}
      style={styles.hit}
      {...(hoverColor ? ({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object) : null)}
    >
      <View style={[styles.track, { height: barHeight, borderRadius: barHeight, backgroundColor: track }]}>
        <View style={{ width: width * ratio, height: "100%", backgroundColor: hot ? hoverColor : color, borderRadius: barHeight }} />
      </View>
      {hot ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: Math.max(0, Math.min(width - 12, width * ratio - 6)),
            top: 8,
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: colors.white,
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { height: 28, justifyContent: "center" },
  track: { width: "100%", overflow: "hidden" },
});
