// phone: the ring cover drawn with skia strokes (the dark gaps are the background showing through)
import { memo, useMemo } from "react";
import { Canvas, Circle } from "@shopify/react-native-skia";
import { colors } from "../ui/theme";
import { ringCover, ringStroke, type Cells } from "./core";

export const Rings = memo(function Rings({ cells, id, size }: { cells: Cells; id: string; size: number }) {
  const cover = useMemo(() => ringCover(cells, id, size, size), [cells, id, size]);
  return (
    <Canvas style={{ width: size, height: size, backgroundColor: colors.bg }} pointerEvents="none">
      {cover.rings.map((ring, i) => {
        const [r, width] = ringStroke(ring, cover.gap);
        return <Circle key={i} cx={cover.cx} cy={cover.cy} r={r} color={ring.color} style="stroke" strokeWidth={width} />;
      })}
    </Canvas>
  );
});
