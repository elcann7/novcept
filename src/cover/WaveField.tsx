// phone: the Dalga field. rings spread from a point right of the middle and fade into the
// background towards the text; their edges swell outwards slowly, from one reanimated clock
// (ui thread). still = a single frozen frame.
import { memo, useEffect, useMemo } from "react";
import { Canvas, Circle } from "@shopify/react-native-skia";
import { Easing, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { colors } from "../ui/theme";
import { ringCover, type Cells, type Ring } from "./core";

const PERIOD_MS = 9000;
const STILL_T = 0.3;

const Swell = memo(function Swell({ ring, index, gap, cx, cy, t }: { ring: Ring; index: number; gap: number; cx: number; cy: number; t: SharedValue<number> }) {
  const radius = useDerivedValue(() => {
    "worklet";
    const amount = Math.min(2.4, (ring.r1 - ring.r0) * 0.18);
    const outer = ring.r1 - gap / 2 + Math.sin(t.value * Math.PI * 2 - index * 0.55) * amount;
    const inner = (ring.r0 > 0 ? ring.r0 + gap / 2 : 0) + (index > 0 ? Math.sin(t.value * Math.PI * 2 - (index - 1) * 0.55) * amount : 0);
    return (inner + outer) / 2;
  });
  const width = useDerivedValue(() => {
    "worklet";
    const amount = Math.min(2.4, (ring.r1 - ring.r0) * 0.18);
    const outer = ring.r1 - gap / 2 + Math.sin(t.value * Math.PI * 2 - index * 0.55) * amount;
    const inner = (ring.r0 > 0 ? ring.r0 + gap / 2 : 0) + (index > 0 ? Math.sin(t.value * Math.PI * 2 - (index - 1) * 0.55) * amount : 0);
    return Math.max(0.5, outer - inner);
  });
  return <Circle cx={cx} cy={cy} r={radius} color={ring.color} style="stroke" strokeWidth={width} />;
});

export const WaveField = memo(function WaveField({ cells, width, height, still }: { cells: Cells; width: number; height: number; still: boolean }) {
  const cover = useMemo(() => ringCover(cells, "wave", width, height, { centre: [0.84, 0.5], fadeFrom: 0.12, thickness: 11, background: [28, 28, 28] }), [cells, width, height]);
  const t = useSharedValue(STILL_T);
  useEffect(() => {
    if (still) {
      t.value = STILL_T;
      return;
    }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: PERIOD_MS, easing: Easing.linear }), -1, false);
  }, [still, t]);
  return (
    <Canvas style={{ width, height, backgroundColor: colors.surface }} pointerEvents="none">
      {cover.rings.map((ring, i) => (
        <Swell key={i} ring={ring} index={i} gap={cover.gap} cx={cover.cx} cy={cover.cy} t={t} />
      ))}
    </Canvas>
  );
});
