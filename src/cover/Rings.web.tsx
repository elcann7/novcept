// browser: the ring cover on a 2d canvas (skia would need canvaskit on the web)
import { createElement, memo, useEffect, useRef } from "react";
import { colors } from "../ui/theme";
import { ringCover, ringStroke, type Cells } from "./core";

export const Rings = memo(function Rings({ cells, id, size }: { cells: Cells; id: string; size: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(size * scale);
    canvas.height = Math.round(size * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, size, size);
    const cover = ringCover(cells, id, size, size);
    for (const ring of cover.rings) {
      const [r, width] = ringStroke(ring, cover.gap);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(cover.cx, cover.cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [cells, id, size]);
  return createElement("canvas", { ref, style: { width: size, height: size, display: "block", pointerEvents: "none" } });
});
