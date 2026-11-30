// phone: the Dalga field. dots of one color share a skia path that is rebuilt on the
// ui thread every frame from one reanimated clock; still = a single frozen frame.
import { memo, useEffect, useMemo } from "react";
import { Canvas, Path, Skia } from "@shopify/react-native-skia";
import { Easing, useDerivedValue, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { waveDots, type Cells, type WaveDot } from "./core";

const PERIOD_MS = 9000;
const STILL_T = 0.3;

interface Bucket {
  color: string;
  /** flat [x, y, r, phase, ...] in pixels */
  data: number[];
}

/** nearby colors share one path: 4 bits per channel -> a few dozen paths per card */
function bucketize(dots: WaveDot[], cell: number, cellY: number): Bucket[] {
  const by = new Map<string, Bucket>();
  for (const dot of dots) {
    const key = dot.color.replace(/^#(.)(.)(.)(.)(.)(.)$/, "#$1$3$5");
    let bucket = by.get(key);
    if (!bucket) by.set(key, (bucket = { color: dot.color, data: [] }));
    bucket.data.push(dot.x * cell, dot.y * cellY, dot.r * cell * 0.52, dot.phase);
  }
  return [...by.values()];
}

const BucketPath = memo(function BucketPath({ bucket, t }: { bucket: Bucket; t: { value: number } }) {
  const path = useDerivedValue(() => {
    "worklet";
    const p = Skia.PathBuilder.Make();
    const d = bucket.data;
    for (let i = 0; i < d.length; i += 4) {
      const k = 0.78 + 0.22 * Math.sin(t.value * Math.PI * 2 - d[i + 3]!);
      p.addCircle(d[i]!, d[i + 1]!, d[i + 2]! * k);
    }
    return p.detach();
  });
  return <Path path={path} color={bucket.color} />;
});

export const WaveField = memo(function WaveField({
  cells,
  width,
  height,
  still,
}: {
  cells: Cells;
  width: number;
  height: number;
  still: boolean;
}) {
  const buckets = useMemo(() => bucketize(waveDots(cells), width / cells.cols, height / cells.rows), [cells, width, height]);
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
    <Canvas style={{ width, height }} pointerEvents="none">
      {buckets.map((bucket, i) => (
        <BucketPath key={i} bucket={bucket} t={t} />
      ))}
    </Canvas>
  );
});
