// the artwork as a dim, heavily blurred field behind the pc window. two layers cross-fade when the
// artwork changes. colour comes only from the picture; `opacity` keeps it quiet (text stays above 4.5:1).
import { createElement, useEffect, useRef, useState, type CSSProperties } from "react";
import { StyleSheet, View } from "react-native";

interface Layer {
  uri: string;
  shown: boolean;
  key: number;
}

export function Backdrop({
  uri,
  opacity = 0.28,
  blur = 70,
  fadeOut = false,
  height,
}: {
  uri?: string;
  opacity?: number;
  blur?: number;
  /** fade to nothing towards the bottom (a wash at the top of a page) */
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
      {layers.map((layer) =>
        createElement("div", {
          key: layer.key,
          style: {
            position: "absolute",
            inset: 0,
            backgroundImage: `url("${layer.uri}")`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: `blur(${blur}px) saturate(1.2)`,
            transform: "scale(1.5)",
            opacity: layer.shown ? opacity : 0,
            transition: "opacity 900ms cubic-bezier(0.16,1,0.3,1)",
            ...(fadeOut ? { WebkitMaskImage: "linear-gradient(#000, transparent)", maskImage: "linear-gradient(#000, transparent)" } : null),
          } as CSSProperties,
        }),
      )}
    </View>
  );
}
