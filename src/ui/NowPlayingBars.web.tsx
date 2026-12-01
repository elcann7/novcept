// browser: the now-playing marker, 3 equalizer bars driven by requestAnimationFrame.
// they hold a still shape when paused, with reduced motion, or when the tab is hidden.
import { tr } from "../i18n";
import { createElement, memo, useEffect, useRef } from "react";
import { colors } from "./theme";

const SIZE = 12;
const REST = [0.5, 1, 0.7];

export const NowPlayingBars = memo(function NowPlayingBars({ playing }: { playing: boolean }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    const set = (values: number[]) =>
      values.forEach((v, i) => {
        const el = bars.current[i];
        if (el) el.style.height = `${Math.max(2, v * SIZE)}px`;
      });
    set(REST);
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!playing || reduce) return;
    let frame = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const t = now / 1000;
      set([0.5 + 0.5 * Math.sin(t * 6.1), 0.5 + 0.5 * Math.sin(t * 7.3 + 1.7), 0.5 + 0.5 * Math.sin(t * 5.3 + 3.1)].map((v) => 0.2 + v * 0.8));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  return createElement(
    "span",
    {
      role: "img",
      "aria-label": tr("player.nowPlaying"),
      style: { display: "inline-flex", alignItems: "flex-end", justifyContent: "space-between", width: SIZE, height: SIZE, flexShrink: 0 },
    },
    [0, 1, 2].map((i) =>
      createElement("span", {
        key: i,
        ref: (el: HTMLSpanElement | null) => {
          bars.current[i] = el;
        },
        style: { width: 3, height: REST[i]! * SIZE, borderRadius: 1, backgroundColor: colors.text, display: "block" },
      }),
    ),
  );
});
