// browser: the dot grid on a 2d canvas (skia would need canvaskit on the web)
import { createElement, memo, useEffect, useRef } from "react";
import { dotsOf, type Cells } from "./core";

export const Dots = memo(function Dots({ cells, width, height }: { cells: Cells; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const cell = width / cells.cols;
    for (const dot of dotsOf(cells)) {
      ctx.fillStyle = dot.color;
      ctx.beginPath();
      ctx.arc(dot.x * cell, dot.y * (height / cells.rows), dot.r * cell * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [cells, width, height]);
  return createElement("canvas", { ref, style: { width, height, display: "block", pointerEvents: "none" } });
});
