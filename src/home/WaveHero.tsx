import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../ui/Text";
import { router } from "expo-router";
import { Icon } from "../ui/components";
import { colors, fontSize, radius, space, type } from "../ui/theme";
import { WAVE_GRID, normalizeCover } from "../cover/core";
import { useCoverCells } from "../cover/useCover";
import { WaveField } from "../cover/WaveField";
import { usePlayer } from "../store/player";
import { useWave, useWaveActive } from "../store/wave";

const HEIGHT = 200;

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => alive && setReduce(on));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * "Dalğa", the endless personal radio. the card's background is a slowly rippling
 * set of rings coloured from the top taste artist's picture; it holds still with reduced motion.
 */
export function WaveHero({ art }: { art: string }) {
  const { width: window } = useWindowDimensions();
  const width = window - space(4) * 2;
  const still = useReduceMotion();
  const sources = useMemo(() => (art ? [normalizeCover(art)] : []), [art]);
  const cells = useCoverCells("wave", sources, WAVE_GRID);
  const active = useWaveActive();
  const playing = usePlayer((state) => state.playing);
  const loading = useWave((state) => state.loading);

  const onPlay = () => {
    if (active) usePlayer.getState().toggle();
    else void useWave.getState().start();
  };
  const showPause = active && playing;

  return (
    <View style={[styles.card, { width, height: HEIGHT }]}>
      {cells ? (
        <View style={StyleSheet.absoluteFill}>
          <WaveField cells={cells} width={width} height={HEIGHT} still={still} />
        </View>
      ) : null}
      <View style={styles.content} pointerEvents="box-none">
        <View>
          <Text style={[type.display, styles.title]}>Dalğa</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            Zövqünə görə, sonu yoxdur
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={onPlay}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={showPause ? "Dayandır" : "Dalğanı çal"}
            style={({ pressed }) => [styles.play, pressed && { opacity: 0.85 }]}
          >
            {loading ? <ActivityIndicator color={colors.onAccent} /> : <Icon name={showPause ? "pause" : "play"} size={24} color={colors.onAccent} />}
          </Pressable>
          <Pressable
            onPress={() => router.push("/wave-tune")}
            accessibilityRole="button"
            accessibilityLabel="Dalğanı tənzimlə"
            style={({ pressed }) => [styles.tune, pressed && { opacity: 0.75 }]}
          >
            <Icon name="options-outline" size={20} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "center", marginTop: space(5), borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  content: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, padding: space(5), justifyContent: "space-between" },
  title: { color: colors.text },
  subtitle: { color: colors.secondary, fontSize: fontSize.subhead, marginTop: space(1) },
  actions: { flexDirection: "row", alignItems: "center", gap: space(3) },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  tune: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
});
