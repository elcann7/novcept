// Novcept studio atmosphere: combines vivid dynamic radial studio washes (always alive even on
// dark/B&W covers) with a soft blurred artwork veil and matte dark vignette (zero neon).
import { createElement, useEffect, useRef, useState, type CSSProperties } from "react";
import { StyleSheet, View } from "react-native";

interface Layer {
  uri: string;
  shown: boolean;
  key: number;
}

export function Backdrop({
  uri,
  rgbCss = "88, 172, 110",
  rgb2Css = "42, 102, 86",
  opacity = 0.34,
  blur = 82,
  fadeOut = false,
  height,
}: {
  uri?: string;
  rgbCss?: string;
  rgb2Css?: string;
  opacity?: number;
  blur?: number;
  fadeOut?: boolean;
  height?: number;
}) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const counter = useRef(0);

  useEffect(() => {
    if (!uri) {
      setLayers((current) => current.map((l) => ({ ...l, shown: false })));
      const id = setTimeout(() => setLayers([]), 900);
      return () => clearTimeout(id);
    }
    const key = ++counter.current;
    setLayers((current) => (current[current.length - 1]?.uri === uri ? current : [...current.slice(-1), { uri, shown: false, key }]));
    const raf = requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setLayers((current) => current.map((l) => ({ ...l, shown: l.uri === uri }))),
      ),
    );
    const done = setTimeout(() => setLayers((current) => current.filter((l) => l.shown)), 1100);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [uri]);

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, height ? { bottom: undefined, height } : null, { overflow: "hidden" }]}>
      {/* Vivid studio radial wash — never dies when playing from search or B&W albums */}
      {!fadeOut &&
        createElement("div", {
          style: {
            position: "absolute",
            inset: "-10%",
            background: `
              radial-gradient(58% 48% at 18% 8%, rgba(${rgbCss}, 0.34) 0%, rgba(${rgbCss}, 0.12) 45%, transparent 74%),
              radial-gradient(52% 46% at 82% 14%, rgba(${rgb2Css}, 0.28) 0%, rgba(${rgb2Css}, 0.08) 48%, transparent 74%)
            `,
            transition: "background 760ms cubic-bezier(0.22,1,0.36,1)",
            pointerEvents: "none",
          } satisfies CSSProperties,
        })}

      {layers.map((layer) =>
        createElement("div", {
          key: layer.key,
          style: {
            position: "absolute",
            inset: "-12%",
            backgroundImage: `url("${layer.uri}")`,
            backgroundSize: "cover",
            backgroundPosition: "center 20%",
            filter: `blur(${blur}px) saturate(1.4) brightness(0.88)`,
            transform: "scale(1.22)",
            opacity: layer.shown ? opacity : 0,
            transition: "opacity 820ms cubic-bezier(0.22,1,0.36,1)",
            ...(fadeOut
              ? { WebkitMaskImage: "linear-gradient(#000 0%, transparent 100%)", maskImage: "linear-gradient(#000 0%, transparent 100%)" }
              : { WebkitMaskImage: "linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.32) 50%, transparent 90%)", maskImage: "linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.32) 50%, transparent 90%)" }),
          } as CSSProperties,
        }),
      )}
      {!fadeOut &&
        createElement("div", {
          style: {
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, rgba(9,9,11,0.10) 0%, rgba(9,9,11,0.46) 56%, rgba(9,9,11,0.95) 100%)",
            pointerEvents: "none",
          } as CSSProperties,
        })}
    </View>
  );
}
