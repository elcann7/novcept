import { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { blackAlpha, colors } from "./theme";
import { useSettings } from "../store/settings";
import { useDesktop } from "./desktop/desktop";

// a living backdrop made from the artwork: two heavily blurred copies drift and turn
// slowly against each other, so the colors of the song move behind the screen.
// a new artwork fades in over the old one.
function Layer({ uri, size, duration, reverse, scale }: { uri: string; size: number; duration: number; reverse?: boolean; scale: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  const motion = useSettings((state) => state.ambientMotion);
  useEffect(() => {
    if (!motion) return;
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin, duration, motion]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: reverse ? ["360deg", "0deg"] : ["0deg", "360deg"] });
  const drift = spin.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-size * 0.08, size * 0.08, -size * 0.08] });
  return (
    <Animated.View
      style={{
        position: "absolute",
        width: size,
        height: size,
        left: "50%",
        top: "50%",
        marginLeft: -size / 2,
        marginTop: -size / 2,
        transform: [{ translateX: drift }, { rotate }, { scale }],
      }}
    >
      <Image source={{ uri }} style={StyleSheet.absoluteFill} blurRadius={60} contentFit="cover" />
    </Animated.View>
  );
}

export function AmbientBackground({
  uri,
  dim = 0.45,
  fadeTo = colors.bg,
}: {
  uri?: string;
  /** 0 = full color, 1 = black */
  dim?: number;
  /** color the bottom fades into (the page background) */
  fadeTo?: string;
}) {
  const { width, height } = useWindowDimensions();
  const desktop = useDesktop();
  const size = Math.max(width, height) * 1.25;
  const [layers, setLayers] = useState<{ uri: string; key: number }[]>(uri ? [{ uri, key: 0 }] : []);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!uri || layers[layers.length - 1]?.uri === uri) return;
    setLayers((current) => [...current.slice(-1), { uri, key: Date.now() }]);
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: true }).start(() =>
      setLayers((current) => current.slice(-1)),
    );
  }, [uri]); // eslint-disable-line react-hooks/exhaustive-deps

  // pc: the shell already paints the song's backdrop behind every page, a second one
  // (clipped to a strip) would leave a seam. the full-screen player passes its own fadeTo.
  if (desktop && fadeTo === colors.bg) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      {layers.map((layer, i) => (
        <Animated.View
          key={layer.key}
          style={[StyleSheet.absoluteFill, i === layers.length - 1 && layers.length > 1 ? { opacity: fade } : null]}
        >
          <Layer uri={layer.uri} size={size} duration={46000} scale={1.1} />
          <Layer uri={layer.uri} size={size * 0.8} duration={31000} reverse scale={1.35} />
        </Animated.View>
      ))}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: blackAlpha(dim) }]} />
      <LinearGradient colors={["transparent", "transparent", fadeTo]} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden", backgroundColor: colors.bg },
});
