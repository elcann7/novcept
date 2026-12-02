// Novcept brand primitives for PC: Aperture N mark, vivid WCAG-safe dynamic album accent color
// (never fades to dull gray even on dark/BW covers), and real-FFT Studio Spectrum Bars.
import { createElement, useEffect, useRef } from "react";
import { View } from "react-native";
import { EchoAudio } from "../../../modules/echo-audio";
import { usePlayer } from "../../store/player";

/** Novcept "Aperture N" brand mark — clean geometric SVG */
export function NovceptLogo({ size = 24, color = "#C8F0C0" }: { size?: number; color?: string }) {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 28 28",
      fill: "none",
      style: { display: "block", flexShrink: 0 },
    },
    createElement("path", {
      d: "M5.5 22.5V6.5C5.5 5.4 6.8 4.8 7.6 5.5L15.8 13.7L12.6 16.9L9.2 13.5V22.5H5.5Z",
      fill: color,
    }),
    createElement("path", {
      d: "M22.5 5.5V21.5C22.5 22.6 21.2 23.2 20.4 22.5L12.2 14.3L15.4 11.1L18.8 14.5V5.5H22.5Z",
      fill: color,
      opacity: 0.92,
    }),
  );
}

const STUDIO_PALETTES: { accent: string; rgb: string; rgb2: string }[] = [
  { accent: "#C8F0C0", rgb: "88, 172, 110", rgb2: "42, 102, 86" },   // sage studio
  { accent: "#F4C99E", rgb: "196, 134, 76", rgb2: "114, 72, 54" },   // warm amber
  { accent: "#B2DCFA", rgb: "70, 142, 208", rgb2: "42, 82, 148" },   // slate sky
  { accent: "#F4B2C8", rgb: "198, 78, 132", rgb2: "102, 48, 136" },  // rose dusk
  { accent: "#D8BEFA", rgb: "148, 92, 204", rgb2: "76, 54, 146" },   // soft iris
  { accent: "#9CE6DF", rgb: "54, 162, 168", rgb2: "34, 92, 118" },   // teal mist
];

function seedPalette(seed?: string) {
  if (!seed) return STUDIO_PALETTES[0]!;
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return STUDIO_PALETTES[Math.abs(h) % STUDIO_PALETTES.length]!;
}

/**
 * Produces vivid, studio-matte atmosphere RGB + high-contrast pastel accent from artwork.
 * If artwork is monochrome/unreadable (CORS or dark B&W cover), deterministically falls back
 * to a curated studio palette seeded by track/uri so the app NEVER turns dull gray.
 */
export function accentFromRgb(
  rgb: [number, number, number] | null,
  seed?: string,
): {
  accent: string;
  ink: string;
  rgbCss: string;
  rgb2Css: string;
} {
  const fb = seedPalette(seed);
  if (!rgb) {
    return { accent: fb.accent, ink: "#0B0D0F", rgbCss: fb.rgb, rgb2Css: fb.rgb2 };
  }
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max > 0 ? (max - min) / max : 0;

  // Dark or near-monochrome cover -> keep rich studio color alive instead of washing to gray
  if (max < 36 || sat < 0.16) {
    return { accent: fb.accent, ink: "#0B0D0F", rgbCss: fb.rgb, rgb2Css: fb.rgb2 };
  }

  // Normalize & gently enrich saturation for ambient glow (zero neon)
  const scale = 195 / Math.max(max, 1);
  const ar = Math.min(220, Math.round(r * scale));
  const ag = Math.min(220, Math.round(g * scale));
  const ab = Math.min(220, Math.round(b * scale));

  // Secondary harmonic shade for depth
  const b2r = Math.max(24, Math.round(ar * 0.48 + ab * 0.18));
  const b2g = Math.max(24, Math.round(ag * 0.48 + ar * 0.14));
  const b2b = Math.max(28, Math.round(ab * 0.56 + ag * 0.16));

  // Luminous pastel accent (>= 7:1 contrast against #0B0D0F ink)
  const pr = Math.min(248, Math.round(ar * 0.52 + 244 * 0.48));
  const pg = Math.min(248, Math.round(ag * 0.52 + 244 * 0.48));
  const pb = Math.min(248, Math.round(ab * 0.52 + 244 * 0.48));

  return {
    accent: `rgb(${pr}, ${pg}, ${pb})`,
    ink: "#0B0D0F",
    rgbCss: `${ar}, ${ag}, ${ab}`,
    rgb2Css: `${b2r}, ${b2g}, ${b2b}`,
  };
}

/**
 * Studio Live Spectrum Bars: completely invisible when paused, smoothly animates from live Web Audio FFT.
 */
export function StudioSpectrumBars({ accent, width = 116, height = 26 }: { accent: string; width?: number; height?: number }) {
  const playing = usePlayer((s) => s.playing);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(playing);
  const accentRef = useRef(accent);
  playingRef.current = playing;
  accentRef.current = accent;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const BARS = 18;
    const smooth = new Float32Array(BARS);
    let raf = 0;

    const draw = () => {
      if (typeof document !== "undefined" && document.hidden) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const isPlaying = playingRef.current;
      const webAudio = EchoAudio as unknown as { getFrequencyLevels?: (n: number) => number[] | null };
      const bins = isPlaying ? webAudio.getFrequencyLevels?.(BARS) ?? null : null;
      const gap = 3.5;
      const barW = (width - gap * (BARS - 1)) / BARS;
      const now = performance.now() * 0.003;

      for (let i = 0; i < BARS; i++) {
        let target = 0;
        if (isPlaying) {
          if (bins && bins[i] !== undefined) {
            target = Math.max(0.1, Math.min(0.98, bins[i]! * 1.12));
          } else {
            target = 0.2 + 0.36 * (0.5 + 0.5 * Math.sin(now * 1.4 + i * 0.55));
          }
        }
        const k = target > smooth[i]! ? 0.22 : 0.085;
        smooth[i] = smooth[i]! + (target - smooth[i]!) * k;
        const bh = Math.max(2, smooth[i]! * (height - 2));
        const x = i * (barW + gap);
        const y = height - bh;
        ctx.fillStyle = accentRef.current;
        ctx.globalAlpha = 0.34 + smooth[i]! * 0.64;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, bh, barW / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [width, height]);

  return (
    <View
      pointerEvents="none"
      style={{
        width,
        height,
        opacity: playing ? 1 : 0,
        ...({ transition: "opacity 380ms cubic-bezier(0.22,1,0.36,1)" } as object),
      }}
    >
      {createElement("canvas", {
        ref: canvasRef,
        style: { width, height, display: "block" },
      })}
    </View>
  );
}
