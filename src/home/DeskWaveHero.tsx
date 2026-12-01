import { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { AppIcon } from "../ui/icons";
import { Press } from "../ui/Press";
import { colors, fonts, panel, radius, type, whiteAlpha } from "../ui/theme";
import { PlayDisc, Rise } from "../ui/desktop/deskKit";
import { PAGE_PAD } from "../ui/desktop/Cards";
import { WAVE_GRID, normalizeCover } from "../cover/core";
import { useCoverCells } from "../cover/useCover";
import { WaveField } from "../cover/WaveField";
import { usePlayer } from "../store/player";
import { useWave, useWaveActive } from "../store/wave";
import { useT } from "../i18n";

const HEIGHT = 320;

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
 * pc "Dalğa": the endless personal radio as the page's opening. the ring field (coloured from the top
 * taste artist's picture, rippling slowly) fills the right half; the word sits in the poster face.
 */
export function DeskWaveHero({ art, width }: { art: string; width: number }) {
  const t = useT();
  const still = useReduceMotion();
  const sources = useMemo(() => (art ? [normalizeCover(art)] : []), [art]);
  const cells = useCoverCells("wave", sources, WAVE_GRID);
  const active = useWaveActive();
  const playing = usePlayer((s) => s.playing);
  const loading = useWave((s) => s.loading);
  const inner = width - PAGE_PAD * 2;
  const showPause = active && playing;

  const onPlay = () => {
    if (active) usePlayer.getState().toggle();
    else void useWave.getState().start();
  };

  return (
    <Rise style={{ paddingHorizontal: PAGE_PAD }}>
      <View style={[styles.card, { width: inner, height: HEIGHT }]}>
        {cells ? (
          <View style={StyleSheet.absoluteFill}>
            <WaveField cells={cells} width={inner} height={HEIGHT} still={still} />
          </View>
        ) : null}
        <View style={styles.content} pointerEvents="box-none">
          <View>
            <Text style={[type.micro, { color: colors.secondary, textTransform: "uppercase", letterSpacing: 1.4 }]}>{t("wave.personalRadio")}</Text>
            <Text style={styles.title}>{t("wave.name")}</Text>
            <Text style={[type.body, { color: colors.secondary, fontSize: 16, marginTop: 2 }]} numberOfLines={1}>
              {t("wave.tagline")}
            </Text>
          </View>
          <View style={styles.actions}>
            <Press
              onPress={onPlay}
              disabled={loading}
              haptic="light"
              scale="button"
              accessibilityLabel={showPause ? t("common.pause") : t("wave.play")}
            >
              {({ hovered }) =>
                loading ? (
                  <View style={styles.loadingDisc}>
                    <ActivityIndicator color={colors.onAccent} />
                  </View>
                ) : (
                  <View style={[{ transform: [{ scale: hovered ? 1.05 : 1 }] }, GROW]}>
                    <HeroDisc pause={showPause} hovered={hovered} />
                  </View>
                )
              }
            </Press>
            <Press
              onPress={() => router.push("/wave-tune")}
              scale="button"
              accessibilityLabel={t("wave.tune")}
              hoverColor={whiteAlpha(0.18)}
              baseColor={whiteAlpha(0.1)}
              style={styles.tune}
            >
              {({ hovered }) => (
                <>
                  <AppIcon name="options-outline" size={20} color={colors.white} />
                  <Text style={[type.bodyStrong, { color: hovered ? colors.white : colors.text }]}>{t("wave.tuneShort")}</Text>
                </>
              )}
            </Press>
          </View>
        </View>
      </View>
    </Rise>
  );
}

function HeroDisc({ pause, hovered }: { pause: boolean; hovered: boolean }) {
  if (!pause) return <PlayDisc size={60} hovered={hovered} glyph={26} />;
  return (
    <View style={[styles.loadingDisc, hovered && { backgroundColor: "#E8E8E8" }]}>
      <AppIcon name="pause" size={26} color={colors.onAccent} />
    </View>
  );
}

const GROW = { transitionProperty: "transform", transitionDuration: "160ms", transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)" } as object;

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: panel.hover },
  content: { ...StyleSheet.absoluteFill, padding: 36, justifyContent: "space-between" },
  title: { fontFamily: fonts.display, fontWeight: "800", fontSize: 96, lineHeight: 92, letterSpacing: -2.4, color: colors.text, marginTop: 8 },
  actions: { flexDirection: "row", alignItems: "center", gap: 14 },
  loadingDisc: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white, alignItems: "center", justifyContent: "center" },
  tune: { height: 44, paddingHorizontal: 18, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 10 },
});
