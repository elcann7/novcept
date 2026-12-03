import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Text } from "../ui/Text";
import { Icon } from "../ui/components";
import { Press } from "../ui/Press";
import { enterItem } from "../ui/motion";
import { colors, whiteAlpha } from "../ui/theme";
import { usePlayer } from "../store/player";
import { useSettings, type WaveNovelty } from "../store/settings";
import { useWave, useWaveActive } from "../store/wave";

// the exact moods of Novcept-PC's HomeScreen
export const MOODS = [
  { id: "for-you", label: "For You" },
  { id: "late-night", label: "Late Night" },
  { id: "focus", label: "Focus" },
  { id: "chill", label: "Chill" },
  { id: "energetic", label: "Energetic" },
  { id: "melancholy", label: "Melancholy" },
] as const;

const DISCOVERY: Record<WaveNovelty, string> = { known: "familiar", balanced: "discovery", fresh: "fresh" };

/**
 * "Your Wave": Novcept-PC's hero card on a phone. matte surface, hairline border, the top artist's
 * picture as a faint tint in the corner, mood chips inside the card, Play Wave + Configure at the bottom.
 */
export function WaveHero({ art }: { art: string }) {
  const active = useWaveActive();
  const playing = usePlayer((state) => state.playing);
  const loading = useWave((state) => state.loading);
  const mood = useWave((state) => state.mood);
  const bestParts = useWave((state) => state.bestParts);
  const novelty = useSettings((state) => state.waveNovelty);

  const onPlay = () => {
    if (active) usePlayer.getState().toggle();
    else void useWave.getState().start();
  };
  const showPause = active && playing;

  return (
    <Animated.View entering={enterItem(1)} style={styles.card}>
      {art ? (
        <View pointerEvents="none" style={styles.tint}>
          <Image source={{ uri: art }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} />
          <LinearGradient colors={[whiteAlpha(0), colors.surface]} start={{ x: 1, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}

      <View style={styles.topRow}>
        <View style={styles.eyebrowRow}>
          <Text style={styles.eyebrow} numberOfLines={1}>
            PERSONAL STATION
          </Text>
        </View>
        <View style={styles.switch}>
          {([false, true] as const).map((on) => {
            const selected = bestParts === on;
            return (
              <Press
                key={String(on)}
                scale="button"
                haptic="select"
                onPress={() => useWave.getState().setBestParts(on)}
                accessibilityState={{ selected }}
                baseColor={selected ? colors.accent : "transparent"}
                hoverColor={selected ? colors.accent : whiteAlpha(0.08)}
                style={styles.switchItem}
              >
                <Text style={[styles.switchText, selected && { color: colors.onAccent }]}>{on ? "Best Parts" : "Full Tracks"}</Text>
              </Press>
            );
          })}
        </View>
      </View>

      <Text style={styles.title}>Your Wave</Text>
      <Text style={styles.subtitle}>Continuous radio shaped around your taste, recent favorites, and current mood.</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.moodScroll} contentContainerStyle={styles.moods}>
        {MOODS.map((m) => {
          const selected = mood === m.id;
          return (
            <Press
              key={m.id}
              scale="button"
              haptic="select"
              disabled={loading}
              onPress={() => void useWave.getState().start(m.id)}
              accessibilityState={{ selected }}
              baseColor={selected ? whiteAlpha(0.13) : whiteAlpha(0.035)}
              hoverColor={whiteAlpha(0.08)}
              style={[styles.mood, selected ? styles.moodOn : styles.moodOff]}
            >
              <Text style={[styles.moodText, selected && { color: colors.text }]}>{m.label}</Text>
            </Press>
          );
        })}
      </ScrollView>

      <View style={styles.actions}>
        <Press
          scale="button"
          haptic="light"
          onPress={onPlay}
          disabled={loading}
          accessibilityLabel={showPause ? "Pause Wave" : "Play Wave"}
          baseColor={colors.accent}
          hoverColor="#E6E6E8"
          style={styles.play}
        >
          {loading ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <>
              <Icon name={showPause ? "pause" : "play"} size={16} color={colors.bg} />
              <Text style={styles.playText}>{showPause ? "Pause Wave" : "Play Wave"}</Text>
            </>
          )}
        </Press>
        <Press
          scale="button"
          haptic="select"
          onPress={() => router.push("/wave-tune")}
          accessibilityLabel="Configure"
          baseColor="transparent"
          hoverColor={whiteAlpha(0.06)}
          style={styles.configure}
        >
          <Icon name="options-outline" size={16} />
          <Text style={styles.configureText}>Configure</Text>
        </Press>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 20,
    padding: 18,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  tint: { position: "absolute", top: -36, right: -36, width: 240, height: 240, opacity: 0.28 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  eyebrow: { fontSize: 10.5, fontWeight: "700", letterSpacing: 1.2, color: colors.tertiary },
  dot: { fontSize: 11, color: colors.tertiary },
  mix: { fontSize: 11.5, fontWeight: "500", color: colors.secondary, flexShrink: 1 },
  switch: { flexDirection: "row", padding: 3, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.35)", borderWidth: 1, borderColor: whiteAlpha(0.08) },
  switchItem: { height: 24, paddingHorizontal: 9, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  switchText: { fontSize: 11, fontWeight: "600", color: colors.tertiary },
  title: { fontSize: 29, fontWeight: "700", letterSpacing: -0.4, lineHeight: 33, color: colors.text },
  subtitle: { fontSize: 13.5, lineHeight: 19, color: colors.secondary, marginTop: 4 },
  moodScroll: { marginTop: 16, marginHorizontal: -18 },
  moods: { gap: 6, paddingHorizontal: 18 },
  mood: { height: 32, paddingHorizontal: 12, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  moodOn: { borderColor: whiteAlpha(0.2) },
  moodOff: { borderColor: whiteAlpha(0.08) },
  moodText: { fontSize: 12, fontWeight: "600", color: colors.secondary },
  actions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20 },
  play: { height: 40, paddingHorizontal: 20, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.accent },
  playText: { fontSize: 14, fontWeight: "700", color: colors.bg },
  configure: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: whiteAlpha(0.12),
  },
  configureText: { fontSize: 14, fontWeight: "600", color: colors.text },
});
