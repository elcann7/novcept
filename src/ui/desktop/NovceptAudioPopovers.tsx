// Floating studio audio popovers for Novcept PC:
// 1. Speed / Pitch / Reverb (precision tick-ruler sliders + toggles)
// 2. 10-Band Equalizer (Enhance / Genres / Accents / Mine + pixel-centered vertical sliders)
// Rendered via portal onto document.body; clicks inside stopPropagation so tab/preset changes never dismiss them.
import { createElement, useEffect, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { NORMAL_EFFECTS, usePlayer } from "../../store/player";
import { readJson, writeJson } from "../../store/storage";
import { artistLine } from "../../services/types";
import { formatTime } from "../theme";

const SPEED_PRESETS = [0.8, 0.9, 1.0, 1.15, 1.25, 1.35];
const EQ_LABELS = ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"];
const MINE_KEY = "novcept.eq.mine.v1";

const EQ_CATS: Record<string, Record<string, number[]>> = {
  Enhance: {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    Studio: [2, 1, 0, 0, 0, 1, 2, 2, 1, 1],
    Warm: [3, 3, 2, 1, 0, -1, -1, 0, 1, 1],
    Crystal: [0, 0, 0, 0, 1, 2, 3, 4, 4, 3],
    "Late Night": [3, 2, 1, 0, -1, -1, 0, 1, 2, 1],
    Cinema: [4, 3, 1, 0, -1, 0, 1, 2, 3, 4],
  },
  Genres: {
    Pop: [-1, 1, 3, 3, 1, 0, 1, 2, 2, 1],
    Rock: [4, 3, 1, -1, -1, 1, 3, 4, 4, 3],
    "Hip-Hop": [5, 5, 3, 1, -1, 0, 1, 2, 2, 3],
    Electronic: [4, 4, 2, 0, -2, 1, 2, 4, 4, 5],
    Indie: [1, 2, 1, 0, 1, 2, 2, 1, 1, 0],
    Acoustic: [2, 1, 1, 1, 2, 2, 2, 2, 1, 1],
  },
  Accents: {
    Bass: [5, 4, 3, 1, 0, 0, 0, 0, 0, 0],
    "Deep Bass": [7, 6, 4, 1, -1, 0, 0, 1, 1, 1],
    "Less Bass": [-5, -4, -2, 0, 0, 1, 1, 1, 1, 0],
    Vocal: [-2, -1, 0, 2, 4, 4, 3, 1, 0, -1],
    Treble: [0, 0, 0, 0, 0, 1, 3, 4, 5, 5],
    Loudness: [5, 4, 2, 0, -1, 0, 0, 2, 4, 5],
  },
  Mine: {},
};

const POPOVER_BASE = (rgbCss: string, width: number, right: number): CSSProperties => ({
  position: "fixed",
  bottom: 94,
  right,
  width,
  zIndex: 9500,
  borderRadius: 18,
  background: `linear-gradient(160deg, rgba(${rgbCss}, 0.22) 0%, rgba(18, 18, 22, 0.94) 50%, rgba(13, 13, 17, 0.97) 100%)`,
  border: "1px solid rgba(255, 255, 255, 0.14)",
  backdropFilter: "blur(30px) saturate(1.25)",
  WebkitBackdropFilter: "blur(30px) saturate(1.25)",
  boxShadow: "0 28px 70px rgba(0, 0, 0, 0.72)",
  padding: 18,
  display: "flex",
  flexDirection: "column",
  gap: 14,
  color: "#f6f6f7",
  fontFamily: "Inter, system-ui, sans-serif",
  userSelect: "none",
});

function ToggleSwitch({ on, accent, ink, onToggle }: { on: boolean; accent: string; ink: string; onToggle: () => void }) {
  return createElement(
    "button",
    {
      type: "button",
      onClick: (e: ReactMouseEvent) => {
        e.stopPropagation();
        onToggle();
      },
      style: {
        width: 40,
        height: 22,
        borderRadius: 99,
        border: "none",
        cursor: "pointer",
        position: "relative",
        flexShrink: 0,
        background: on ? accent : "rgba(255,255,255,0.16)",
        transition: "background 160ms ease",
      } satisfies CSSProperties,
    },
    createElement("span", {
      style: {
        position: "absolute",
        top: 3,
        left: 3,
        width: 16,
        height: 16,
        borderRadius: "50%",
        background: on ? ink : "#fff",
        transform: on ? "translateX(18px)" : "translateX(0)",
        transition: "transform 160ms cubic-bezier(0.22,1,0.36,1)",
      } satisfies CSSProperties,
    }),
  );
}

function TickRuler({
  label,
  norm,
  valueText,
  accent,
  onNormChange,
  onStep,
  onReset,
}: {
  label: string;
  norm: number;
  valueText: string;
  accent: string;
  onNormChange: (pct: number) => void;
  onStep: (dir: -1 | 1) => void;
  onReset: () => void;
}) {
  const ticks = 31;
  const clamped = Math.max(0, Math.min(1, norm));
  const activeIdx = Math.round(clamped * (ticks - 1));
  const midIdx = Math.floor(ticks / 2);

  const handleMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const el = e.currentTarget;
    const apply = (clientX: number) => {
      const r = el.getBoundingClientRect();
      onNormChange(Math.max(0, Math.min(1, (clientX - r.left) / r.width)));
    };
    apply(e.clientX);
    const onMove = (ev: MouseEvent) => apply(ev.clientX);
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const stepBtnStyle: CSSProperties = {
    height: 32,
    borderRadius: 9,
    border: "none",
    background: "rgba(255,255,255,0.08)",
    color: "#f6f6f7",
    fontSize: 16,
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
  };

  return createElement(
    "div",
    { style: { display: "flex", flexDirection: "column", gap: 8 } },
    createElement("div", { style: { fontSize: 13, fontWeight: 600 } }, label),
    createElement(
      "div",
      {
        onMouseDown: handleMouseDown,
        style: {
          position: "relative",
          height: 30,
          display: "flex",
          alignItems: "center",
          cursor: "ew-resize",
          padding: "0 4px",
        },
      },
      createElement("div", {
        style: {
          position: "absolute",
          top: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: 0,
          height: 0,
          borderLeft: "5px solid transparent",
          borderRight: "5px solid transparent",
          borderTop: "6px solid rgba(255,255,255,0.5)",
          pointerEvents: "none",
        },
      }),
      createElement(
        "div",
        {
          style: {
            width: "100%",
            height: 18,
            marginTop: 6,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            pointerEvents: "none",
          },
        },
        Array.from({ length: ticks }, (_, i) => {
          const isActive = i === activeIdx;
          const isLit = Math.min(midIdx, activeIdx) <= i && i <= Math.max(midIdx, activeIdx);
          return createElement("span", {
            key: i,
            style: {
              width: 2,
              height: isActive ? 17 : 11,
              borderRadius: 2,
              background: isActive ? "#fff" : isLit ? accent : "rgba(255,255,255,0.22)",
            },
          });
        }),
      ),
    ),
    createElement(
      "div",
      { style: { display: "grid", gridTemplateColumns: "48px 1fr 48px", gap: 8 } },
      createElement("button", { type: "button", style: stepBtnStyle, onClick: (e: ReactMouseEvent) => { e.stopPropagation(); onStep(-1); } }, "−"),
      createElement(
        "button",
        {
          type: "button",
          title: "Click to reset",
          onClick: (e: ReactMouseEvent) => { e.stopPropagation(); onReset(); },
          style: {
            height: 32,
            borderRadius: 9,
            border: "none",
            background: "rgba(255,255,255,0.11)",
            color: "#f6f6f7",
            fontFamily: "ui-monospace, monospace",
            fontSize: 12.5,
            fontWeight: 600,
            cursor: "pointer",
          },
        },
        valueText,
      ),
      createElement("button", { type: "button", style: stepBtnStyle, onClick: (e: ReactMouseEvent) => { e.stopPropagation(); onStep(1); } }, "+"),
    ),
  );
}

export function NovceptFxPopover({
  open,
  onClose,
  accent,
  ink,
  rgbCss,
}: {
  open: boolean;
  onClose: () => void;
  accent: string;
  ink: string;
  rgbCss: string;
}) {
  const effects = usePlayer((s) => s.effects);
  const keepEffects = usePlayer((s) => s.keepEffects);
  const setEffects = usePlayer((s) => s.setEffects);
  const setKeepEffects = usePlayer((s) => s.setKeepEffects);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onDown = () => onClose();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const t = setTimeout(() => window.addEventListener("mousedown", onDown), 0);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const displayedSemitones = effects.linked ? Number((12 * Math.log2(effects.rate)).toFixed(1)) : effects.semitones;
  const speedNorm = (effects.rate - 0.5) / (1.5 - 0.5);
  const pitchNorm = (displayedSemitones + 6) / 12;

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: (e: ReactMouseEvent) => e.stopPropagation(),
        onClick: (e: ReactMouseEvent) => e.stopPropagation(),
        style: POPOVER_BASE(rgbCss, 328, 128),
      },
      // Speed preset row
      createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 4,
            padding: 4,
            borderRadius: 11,
            background: "rgba(255,255,255,0.06)",
          },
        },
        SPEED_PRESETS.map((p) => {
          const active = Math.abs(effects.rate - p) < 0.015;
          return createElement(
            "button",
            {
              key: p,
              type: "button",
              onClick: () => setEffects({ rate: p }),
              style: {
                padding: "6px 0",
                borderRadius: 8,
                border: "none",
                cursor: "pointer",
                fontFamily: "ui-monospace, monospace",
                fontSize: 11,
                fontWeight: active ? 700 : 500,
                background: active ? accent : "transparent",
                color: active ? ink : "rgba(246,246,247,0.68)",
              },
            },
            `x${p === 1 ? "1.0" : p}`,
          );
        }),
      ),
      // Speed ruler
      createElement(TickRuler, {
        label: "Speed",
        norm: speedNorm,
        valueText: `x${effects.rate.toFixed(2)}`,
        accent,
        onNormChange: (pct) => setEffects({ rate: Number((0.5 + pct * 1.0).toFixed(2)) }),
        onStep: (dir) => setEffects({ rate: Math.max(0.5, Math.min(1.5, Number((effects.rate + dir * 0.05).toFixed(2)))) }),
        onReset: () => setEffects({ rate: 1 }),
      }),
      // Pitch ruler
      createElement(TickRuler, {
        label: "Pitch",
        norm: pitchNorm,
        valueText: `${displayedSemitones >= 0 ? "+" : ""}${displayedSemitones.toFixed(1)} st`,
        accent,
        onNormChange: (pct) => {
          const st = Number((-6 + pct * 12).toFixed(1));
          if (effects.linked) setEffects({ rate: Math.max(0.5, Math.min(1.5, Number(Math.pow(2, st / 12).toFixed(2)))) });
          else setEffects({ semitones: st });
        },
        onStep: (dir) => {
          const st = Math.max(-6, Math.min(6, Number((displayedSemitones + dir * 0.5).toFixed(1))));
          if (effects.linked) setEffects({ rate: Math.max(0.5, Math.min(1.5, Number(Math.pow(2, st / 12).toFixed(2)))) });
          else setEffects({ semitones: st });
        },
        onReset: () => setEffects(effects.linked ? { rate: 1 } : { semitones: 0 }),
      }),
      // Toggles
      createElement(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } },
        createElement(
          "div",
          null,
          createElement("div", { style: { fontSize: 13, fontWeight: 600 } }, "Link speed to pitch"),
          createElement("div", { style: { fontSize: 11, color: "rgba(246,246,247,0.58)" } }, "Vinyl & tape style: speed alters pitch"),
        ),
        createElement(ToggleSwitch, { on: effects.linked, accent, ink, onToggle: () => setEffects({ linked: !effects.linked }) }),
      ),
      createElement(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } },
        createElement(
          "div",
          null,
          createElement("div", { style: { fontSize: 13, fontWeight: 600 } }, "Keep across tracks"),
          createElement("div", { style: { fontSize: 11, color: "rgba(246,246,247,0.58)" } }, "Keeps settings active for upcoming tracks"),
        ),
        createElement(ToggleSwitch, { on: keepEffects, accent, ink, onToggle: () => setKeepEffects(!keepEffects) }),
      ),
      createElement(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 } },
        createElement(
          "div",
          null,
          createElement("div", { style: { fontSize: 13, fontWeight: 600 } }, "Reverb"),
          createElement("div", { style: { fontSize: 11, color: "rgba(246,246,247,0.58)" } }, "Atmospheric space & ambient depth"),
        ),
        createElement(ToggleSwitch, {
          on: effects.reverb > 0,
          accent,
          ink,
          onToggle: () => setEffects({ reverb: effects.reverb > 0 ? 0 : 65 }),
        }),
      ),
      effects.reverb > 0
        ? createElement(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: 10, paddingTop: 2 } },
            // Wet/Dry mix slider
            createElement(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 4 } },
              createElement(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "rgba(246,246,247,0.75)" } },
                createElement("span", null, "Wet / Dry"),
                createElement("span", { style: { fontFamily: "ui-monospace, monospace", fontWeight: 600 } }, `${Math.round(effects.reverb)}%`),
              ),
              createElement("input", {
                type: "range",
                min: 1,
                max: 100,
                step: 1,
                value: Math.round(effects.reverb),
                onChange: (e: any) => setEffects({ reverb: Number(e.target.value) }),
                style: { width: "100%", accentColor: accent, cursor: "pointer", height: 4 },
              }),
            ),
            // Room Size slider
            createElement(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 4 } },
              createElement(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "rgba(246,246,247,0.75)" } },
                createElement("span", null, "Room Size"),
                createElement("span", { style: { fontFamily: "ui-monospace, monospace", fontWeight: 600 } }, `${(effects.reverbRoom ?? 3.2).toFixed(1)}s`),
              ),
              createElement("input", {
                type: "range",
                min: 0.6,
                max: 6.0,
                step: 0.2,
                value: effects.reverbRoom ?? 3.2,
                onChange: (e: any) => setEffects({ reverbRoom: Number(e.target.value) }),
                style: { width: "100%", accentColor: accent, cursor: "pointer", height: 4 },
              }),
            ),
            // Decay slider
            createElement(
              "div",
              { style: { display: "flex", flexDirection: "column", gap: 4 } },
              createElement(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: 11.5, color: "rgba(246,246,247,0.75)" } },
                createElement("span", null, "Decay"),
                createElement("span", { style: { fontFamily: "ui-monospace, monospace", fontWeight: 600 } }, `${(effects.reverbDecay ?? 2.4).toFixed(1)}`),
              ),
              createElement("input", {
                type: "range",
                min: 0.8,
                max: 5.0,
                step: 0.2,
                value: effects.reverbDecay ?? 2.4,
                onChange: (e: any) => setEffects({ reverbDecay: Number(e.target.value) }),
                style: { width: "100%", accentColor: accent, cursor: "pointer", height: 4 },
              }),
            ),
          )
        : null,
      createElement(
        "button",
        {
          type: "button",
          onClick: () =>
            setEffects({
              rate: NORMAL_EFFECTS.rate,
              linked: true,
              semitones: 0,
              reverb: 0,
              reverbRoom: NORMAL_EFFECTS.reverbRoom,
              reverbDecay: NORMAL_EFFECTS.reverbDecay,
            }),
          style: {
            height: 30,
            borderRadius: 9,
            border: "1px solid rgba(255,255,255,0.1)",
            background: "rgba(255,255,255,0.04)",
            color: "rgba(246,246,247,0.7)",
            fontSize: 11.5,
            fontWeight: 600,
            cursor: "pointer",
          },
        },
        "Reset Playback FX",
      ),
    ),
    document.body,
  );
}

export function NovceptEqPopover({
  open,
  onClose,
  accent,
  ink,
  rgbCss,
}: {
  open: boolean;
  onClose: () => void;
  accent: string;
  ink: string;
  rgbCss: string;
}) {
  const effects = usePlayer((s) => s.effects);
  const setEffects = usePlayer((s) => s.setEffects);
  const [cat, setCat] = useState<string>("Accents");
  const [mine, setMine] = useState<number[]>(() => readJson<number[]>(MINE_KEY, [3, 2, 1, 0, 0, 1, 2, 3, 2, 2]));

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onDown = () => onClose();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const t = setTimeout(() => window.addEventListener("mousedown", onDown), 0);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 0.1);
  const presets = EQ_CATS[cat] ?? {};

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: (e: ReactMouseEvent) => e.stopPropagation(),
        onClick: (e: ReactMouseEvent) => e.stopPropagation(),
        style: POPOVER_BASE(rgbCss, 384, 78),
      },
      // Header
      createElement(
        "div",
        { style: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 } },
        createElement(
          "div",
          null,
          createElement("div", { style: { fontSize: 17, fontWeight: 800, letterSpacing: "-0.02em" } }, "Equalizer"),
          createElement("div", { style: { fontSize: 12, color: "rgba(246,246,247,0.6)", marginTop: 2 } }, "Shape the sound band by band"),
        ),
        createElement(ToggleSwitch, { on: effects.eqOn, accent, ink, onToggle: () => setEffects({ eqOn: !effects.eqOn }) }),
      ),
      // Categories
      createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 4,
            padding: 4,
            borderRadius: 11,
            background: "rgba(255,255,255,0.06)",
          },
        },
        Object.keys(EQ_CATS).map((c) => {
          const active = cat === c;
          return createElement(
            "button",
            {
              key: c,
              type: "button",
              onClick: () => setCat(c),
              style: {
                padding: "6px 4px",
                borderRadius: 8,
                border: "none",
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                background: active ? "rgba(255,255,255,0.14)" : "transparent",
                color: active ? "#fff" : "rgba(246,246,247,0.62)",
              },
            },
            c,
          );
        }),
      ),
      // Presets grid
      createElement(
        "div",
        { style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 7 } },
        cat === "Mine"
          ? [
              createElement(
                "button",
                {
                  key: "mine-apply",
                  type: "button",
                  onClick: () => setEffects({ eqOn: true, eq: [...mine] }),
                  style: {
                    height: 32,
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    background: same(effects.eq, mine) && effects.eqOn ? "#ececf0" : "rgba(255,255,255,0.08)",
                    color: same(effects.eq, mine) && effects.eqOn ? "#0e0e12" : "rgba(246,246,247,0.8)",
                  },
                },
                "My Custom",
              ),
              createElement(
                "button",
                {
                  key: "mine-save",
                  type: "button",
                  onClick: () => {
                    const next = [...effects.eq];
                    setMine(next);
                    writeJson(MINE_KEY, next);
                  },
                  style: {
                    height: 32,
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    background: "rgba(255,255,255,0.08)",
                    color: accent,
                  },
                },
                "Save Current",
              ),
              createElement(
                "button",
                {
                  key: "mine-flat",
                  type: "button",
                  onClick: () => setEffects({ eq: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }),
                  style: {
                    height: 32,
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    background: "rgba(255,255,255,0.08)",
                    color: "rgba(246,246,247,0.7)",
                  },
                },
                "Reset Flat",
              ),
            ]
          : Object.entries(presets).map(([name, gains]) => {
              const active = effects.eqOn && same(effects.eq, gains);
              return createElement(
                "button",
                {
                  key: name,
                  type: "button",
                  onClick: () => setEffects({ eqOn: true, eq: [...gains] }),
                  style: {
                    height: 32,
                    borderRadius: 9,
                    border: "none",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 600,
                    background: active ? "#ececf0" : "rgba(255,255,255,0.075)",
                    color: active ? "#0e0e12" : "rgba(246,246,247,0.72)",
                  },
                },
                name,
              );
            }),
      ),
      // 10 pixel-centered vertical EQ bands
      createElement(
        "div",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(10, 1fr)",
            gap: 4,
            paddingTop: 6,
            opacity: effects.eqOn ? 1 : 0.45,
            transition: "opacity 160ms",
          },
        },
        EQ_LABELS.map((lbl, i) => {
          const val = Math.round(effects.eq[i] ?? 0);
          return createElement(
            "div",
            {
              key: lbl,
              style: { display: "flex", flexDirection: "column", alignItems: "center", gap: 8 },
            },
            createElement(
              "span",
              {
                style: {
                  fontFamily: "ui-monospace, monospace",
                  fontSize: 10.5,
                  fontWeight: val === 0 ? 400 : 600,
                  color: val === 0 ? "rgba(246,246,247,0.42)" : "#fff",
                },
              },
              val > 0 ? `+${val}` : `${val}`,
            ),
            createElement(
              "div",
              { style: { position: "relative", height: 112, width: "100%" } },
              createElement("input", {
                type: "range",
                min: -10,
                max: 10,
                step: 1,
                value: val,
                onChange: (e: any) => {
                  const next = [...effects.eq];
                  next[i] = Number(e.target.value);
                  setEffects({ eqOn: true, eq: next });
                },
                style: {
                  position: "absolute",
                  left: "50%",
                  top: "50%",
                  width: 104,
                  height: 4,
                  margin: 0,
                  transform: "translate(-50%, -50%) rotate(-90deg)",
                  accentColor: "#ffffff",
                  cursor: "pointer",
                },
              }),
            ),
            createElement(
              "span",
              { style: { fontFamily: "ui-monospace, monospace", fontSize: 10, color: "rgba(246,246,247,0.46)" } },
              lbl,
            ),
          );
        }),
      ),
    ),
    document.body,
  );
}

export function NovceptQueuePopover({
  open,
  onClose,
  accent,
  rgbCss,
}: {
  open: boolean;
  onClose: () => void;
  accent: string;
  rgbCss: string;
}) {
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const radio = usePlayer((s) => s.radio);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onDown = () => onClose();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const t = setTimeout(() => window.addEventListener("mousedown", onDown), 0);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const current = queue[index] ?? null;
  const upcoming = queue.slice(index + 1, index + 40);

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: (e: ReactMouseEvent) => e.stopPropagation(),
        onClick: (e: ReactMouseEvent) => e.stopPropagation(),
        style: {
          ...POPOVER_BASE(rgbCss, 376, 22),
          maxHeight: "min(560px, calc(100vh - 160px))",
          padding: 16,
          gap: 12,
        },
      },
      // Header
      createElement(
        "div",
        { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 } },
        createElement(
          "div",
          null,
          createElement("div", { style: { fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" } }, "Queue"),
          createElement(
            "div",
            { style: { fontSize: 11.5, color: "rgba(246,246,247,0.56)", marginTop: 1 } },
            upcoming.length
              ? `${upcoming.length} upcoming${radio ? " · Endless Radio" : ""}`
              : radio
                ? "Endless Radio will refill automatically"
                : "Queue is empty",
          ),
        ),
        createElement(
          "div",
          { style: { display: "flex", alignItems: "center", gap: 6 } },
          upcoming.length > 0
            ? createElement(
                "button",
                {
                  type: "button",
                  onClick: () => usePlayer.getState().clearUpcoming(),
                  style: {
                    height: 26,
                    padding: "0 10px",
                    borderRadius: 8,
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: "rgba(255,255,255,0.06)",
                    color: "rgba(246,246,247,0.78)",
                    fontSize: 11.5,
                    fontWeight: 600,
                    cursor: "pointer",
                  },
                },
                "Clear",
              )
            : null,
          createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              "aria-label": "Close queue",
              style: {
                width: 26,
                height: 26,
                borderRadius: 8,
                border: "none",
                background: "rgba(255,255,255,0.07)",
                color: "rgba(246,246,247,0.78)",
                fontSize: 15,
                cursor: "pointer",
                display: "grid",
                placeItems: "center",
              },
            },
            "×",
          ),
        ),
      ),
      // Now playing card
      current
        ? createElement(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: 6 } },
            createElement(
              "div",
              { style: { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: accent } },
              "Now Playing",
            ),
            createElement(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: 8,
                  borderRadius: 11,
                  background: "rgba(255,255,255,0.08)",
                  border: `1px solid rgba(${rgbCss}, 0.32)`,
                },
              },
              createElement("img", {
                src: current.artwork,
                alt: "",
                style: { width: 40, height: 40, borderRadius: 7, objectFit: "cover", flexShrink: 0, background: "#1b1b20" },
              }),
              createElement(
                "div",
                { style: { flex: 1, minWidth: 0 } },
                createElement(
                  "div",
                  { style: { fontSize: 13, fontWeight: 700, color: accent, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                  current.title,
                ),
                createElement(
                  "div",
                  { style: { fontSize: 11.5, color: "rgba(246,246,247,0.62)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                  artistLine(current.artists),
                ),
              ),
            ),
          )
        : null,
      // Up next list
      createElement(
        "div",
        { style: { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "rgba(246,246,247,0.48)" } },
        "Up Next",
      ),
      createElement(
        "div",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: 2,
            overflowY: "auto",
            flex: 1,
            minHeight: 0,
            marginRight: -4,
            paddingRight: 4,
          },
        },
        upcoming.length
          ? upcoming.map((tr, i) =>
              createElement(
                "div",
                {
                  key: `${tr.id}-${i}`,
                  onClick: () => void usePlayer.getState().jumpTo(index + 1 + i),
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "6px 7px",
                    borderRadius: 9,
                    cursor: "pointer",
                    transition: "background 120ms",
                  },
                  onMouseEnter: (e: any) => {
                    e.currentTarget.style.background = "rgba(255,255,255,0.07)";
                  },
                  onMouseLeave: (e: any) => {
                    e.currentTarget.style.background = "transparent";
                  },
                },
                createElement("img", {
                  src: tr.artwork,
                  alt: "",
                  style: { width: 36, height: 36, borderRadius: 6, objectFit: "cover", flexShrink: 0, background: "#1b1b20" },
                }),
                createElement(
                  "div",
                  { style: { flex: 1, minWidth: 0 } },
                  createElement(
                    "div",
                    { style: { fontSize: 12.5, fontWeight: 600, color: "#f6f6f7", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                    tr.title,
                  ),
                  createElement(
                    "div",
                    { style: { fontSize: 11, color: "rgba(246,246,247,0.56)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                    artistLine(tr.artists),
                  ),
                ),
                tr.durationMs > 0
                  ? createElement(
                      "span",
                      { style: { fontSize: 11, fontFamily: "ui-monospace, monospace", color: "rgba(246,246,247,0.42)", flexShrink: 0 } },
                      formatTime(tr.durationMs / 1000),
                    )
                  : null,
                createElement(
                  "button",
                  {
                    type: "button",
                    title: "Remove from queue",
                    onClick: (e: ReactMouseEvent) => {
                      e.stopPropagation();
                      usePlayer.getState().removeFromQueue(index + 1 + i);
                    },
                    style: {
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      border: "none",
                      background: "transparent",
                      color: "rgba(246,246,247,0.45)",
                      fontSize: 14,
                      cursor: "pointer",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    },
                  },
                  "×",
                ),
              ),
            )
          : createElement(
              "div",
              { style: { padding: "24px 8px", textAlign: "center", fontSize: 12.5, color: "rgba(246,246,247,0.45)" } },
              "Play any song or mix to build your queue.",
            ),
      ),
    ),
    document.body,
  );
}
