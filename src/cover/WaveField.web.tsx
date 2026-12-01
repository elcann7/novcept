// browser: the Dalga field on a 2d canvas with requestAnimationFrame (about 30 fps).
// it pauses when the card is off screen or the tab is hidden; still = one frozen frame.
import { createElement, memo, useEffect, useRef } from "react";
import { ringCover, type Cells } from "./core";

const PERIOD_MS = 9000;
const STILL_T = 0.3;
const SURFACE = "#1c1c1c";

export const WaveField = memo(function WaveField({ cells, width, height, still }: { cells: Cells; width: number; height: number; still: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const cover = ringCover(cells, "wave", width, height, { centre: [0.84, 0.5], fadeFrom: 0.12, thickness: 11, background: [28, 28, 28] });
    const { cx, cy, gap, rings } = cover;
    const draw = (t: number) => {
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.fillStyle = SURFACE;
      ctx.fillRect(0, 0, width, height);
      rings.forEach((ring, i) => {
        const amount = Math.min(2.4, (ring.r1 - ring.r0) * 0.18);
        const outer = ring.r1 - gap / 2 + Math.sin(t * Math.PI * 2 - i * 0.55) * amount;
        const inner = (ring.r0 > 0 ? ring.r0 + gap / 2 : 0) + (i > 0 ? Math.sin(t * Math.PI * 2 - (i - 1) * 0.55) * amount : 0);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(0.5, outer - inner);
        ctx.beginPath();
        ctx.arc(cx, cy, (inner + outer) / 2, 0, Math.PI * 2);
        ctx.stroke();
      });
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
