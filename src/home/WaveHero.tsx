import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { Icon, Artwork } from "../ui/components";
import { Logo } from "../ui/Logo";
import { Press } from "../ui/Press";
import { PlayPauseIcon } from "../ui/feedback";
import { enterItem } from "../ui/motion";
import { colors, space, type, whiteAlpha } from "../ui/theme";
import { usePlayer } from "../store/player";
import { useWave, useWaveActive } from "../store/wave";
import { useT } from "../i18n";

/**
 * "Dalğa", the endless personal radio, as a Quiet Obsidian station card: matte surface,
 * hairline border, the top artist's picture as a small squircle cover (or the N mark).
 */
export function WaveHero({ art }: { art: string }) {
  const t = useT();
  const active = useWaveActive();
  const playing = usePlayer((state) => state.playing);
  const loading = useWave((state) => state.loading);

  const onPlay = () => {
    if (active) usePlayer.getState().toggle();
    else void useWave.getState().start();
  };
  const showPause = active && playing;

  return (
    <Animated.View entering={enterItem(1)} style={styles.card}>
      <View style={styles.head}>
        {art ? (
          <Artwork uri={art} size={72} style={styles.cover} />
        ) : (
          <View style={[styles.cover, styles.placeholder]}>
            <Logo size={32} color={colors.secondary} />
          </View>
        )}
        <View style={styles.text}>
          <Text style={styles.eyebrow}>PERSONAL RADIO</Text>
          <Text style={styles.title} numberOfLines={1}>
            {t("wave.name")}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {t("wave.tagline")}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <Press
          scale="button"
          haptic="light"
          onPress={onPlay}
          disabled={loading}
          accessibilityLabel={showPause ? t("common.pause") : t("wave.play")}
          baseColor={colors.accent}
          hoverColor="#E6E6E8"
          style={styles.play}
        >
          {loading ? <ActivityIndicator color={colors.onAccent} /> : <PlayPauseIcon playing={showPause} size={24} color={colors.onAccent} />}
        </Press>
        <Press
          scale="button"
          haptic="select"
          onPress={() => router.push("/wave-tune")}
          accessibilityLabel={t("wave.tune")}
          baseColor={colors.elevated}
          hoverColor="#222227"
          style={styles.tune}
        >
          <Icon name="options-outline" size={18} />
          <Text style={styles.tuneLabel}>{t("wave.tune")}</Text>
        </Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: space(4),
    marginTop: space(5),
    padding: 18,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
    gap: space(4),
  },
  head: { flexDirection: "row", alignItems: "center", gap: space(4) },
  cover: { width: 72, height: 72, borderRadius: 14, borderWidth: 1, borderColor: whiteAlpha(0.08), overflow: "hidden" },
  placeholder: { backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, minWidth: 0 },
  eyebrow: { ...type.micro, fontSize: 10, letterSpacing: 1.2, color: colors.tertiary },
  title: { ...type.title, fontSize: 24, lineHeight: 28, marginTop: 2 },
  subtitle: { ...type.subhead, fontSize: 13, marginTop: 2 },
  actions: { flexDirection: "row", alignItems: "center", gap: space(3) },
  play: { width: 52, height: 48, borderRadius: 14, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  tune: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    height: 48,
    paddingHorizontal: space(4),
    borderRadius: 12,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  tuneLabel: { ...type.subhead, color: colors.text, fontWeight: "600" },
});
