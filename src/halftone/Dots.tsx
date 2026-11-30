// phone: the dot grid drawn with skia circles
import { memo, useMemo } from "react";
import { Canvas, Circle } from "@shopify/react-native-skia";
import { dotsOf, type Cells } from "./core";

export const Dots = memo(function Dots({ cells, width, height }: { cells: Cells; width: number; height: number }) {
  const dots = useMemo(() => dotsOf(cells), [cells]);
  const cell = width / cells.cols;
  return (
    <Canvas style={{ width, height }} pointerEvents="none">
      {dots.map((dot, i) => (
        <Circle key={i} cx={dot.x * cell} cy={dot.y * (height / cells.rows)} r={dot.r * cell * 0.52} color={dot.color} />
      ))}
    </Canvas>
  );
});
