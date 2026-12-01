import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "../ui/Text";
import { router } from "expo-router";
import { Icon } from "../ui/components";
import { Press } from "../ui/Press";
import { PlayPauseIcon } from "../ui/feedback";
import { enterItem } from "../ui/motion";
import { colors, panel, radius, space, type } from "../ui/theme";
import { WAVE_GRID, normalizeCover } from "../cover/core";
import { useCoverCells } from "../cover/useCover";
import { WaveField } from "../cover/WaveField";
import { usePlayer } from "../store/player";
import { useWave, useWaveActive } from "../store/wave";
import { useT } from "../i18n";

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
  const t = useT();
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
    <Animated.View entering={enterItem(1)} style={[styles.card, { width, height: HEIGHT }]}>
      {cells ? (
        <View style={StyleSheet.absoluteFill}>
          <WaveField cells={cells} width={width} height={HEIGHT} still={still} />
        </View>
      ) : null}
      <View style={styles.content} pointerEvents="box-none">
        <View>
          <Text style={[type.display, styles.title]}>{t("wave.name")}</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {t("wave.tagline")}
          </Text>
        </View>
        <View style={styles.actions}>
          <Press
            scale="button"
            haptic="light"
            onPress={onPlay}
            disabled={loading}
            accessibilityLabel={showPause ? t("common.pause") : t("wave.play")}
            style={styles.play}
          >
            {loading ? <ActivityIndicator color={colors.onAccent} /> : <PlayPauseIcon playing={showPause} size={26} color={colors.onAccent} />}
          </Press>
          <Press
            scale="button"
            haptic="select"
            onPress={() => router.push("/wave-tune")}
            accessibilityLabel={t("wave.tune")}
            baseColor={colors.elevated}
            hoverColor={panel.elevatedHover}
            style={styles.tune}
          >
            <Icon name="options-outline" size={20} />
          </Press>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: "center", marginTop: space(5), borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  content: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, padding: space(5), justifyContent: "space-between" },
  title: { color: colors.text },
  subtitle: { ...type.subhead, marginTop: space(1) },
  actions: { flexDirection: "row", alignItems: "center", gap: space(3) },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  tune: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
});
