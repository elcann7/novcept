// browser: the Dalga field on a 2d canvas with requestAnimationFrame (about 30 fps).
// it pauses when the card is off screen or the tab is hidden; still = one frozen frame.
import { createElement, memo, useEffect, useRef } from "react";
import { waveDots, waveScale, type Cells } from "./core";

const PERIOD_MS = 9000;
const STILL_T = 0.3;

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
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const dots = waveDots(cells);
    const cell = width / cells.cols;
    const cellY = height / cells.rows;
    const draw = (t: number) => {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const dot of dots) {
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x * cell, dot.y * cellY, dot.r * cell * 0.52 * waveScale(dot.phase, t), 0, Math.PI * 2);
        ctx.fill();
      }
    };
    draw(STILL_T);
    if (still) return;

    let frame = 0;
    let last = 0;
    let visible = true;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      draw((now % PERIOD_MS) / PERIOD_MS);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      sync();
    });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [cells, width, height, still]);
  return createElement("canvas", { ref, style: { width, height, display: "block", pointerEvents: "none" } });
});
