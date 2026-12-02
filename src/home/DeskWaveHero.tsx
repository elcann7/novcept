// Novcept Full-Width Top Hero:
// Left: bold Plus Jakarta Sans "Your Radio" + inline Mood selector (Late Night, Focus, Chill, Energetic,
//       Melancholy, Discovery) + Play, Tune, and Full | Best Parts toggle.
// Right: "Based on a song" interactive seed picker — click any track to start endless radio styled after it,
//        plus live FFT Studio Spectrum Bars (hidden when paused).
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { AppIcon } from "../ui/icons";
import { Artwork } from "../ui/components";
import { Press } from "../ui/Press";
import { colors, whiteAlpha } from "../ui/theme";
import { PAGE_PAD } from "../ui/desktop/Cards";
import { Rise } from "../ui/desktop/deskKit";
import { useCoverColor } from "../ui/desktop/desktop";
import { StudioSpectrumBars, accentFromRgb } from "../ui/desktop/NovceptBrand";
import { usePlayer } from "../store/player";
import { useWave, useWaveActive } from "../store/wave";
import { useSettings } from "../store/settings";
import { search, upNext } from "../services/youtube";
import { isCleanMusicTrack } from "../services/cleanFilter";
import { artistLine, type Track } from "../services/types";
import { useT } from "../i18n";

type MoodDef = {
  id: string;
  label: string;
  mode: "wave" | "discovery" | "curated";
  queries?: string[];
};

const MOODS: MoodDef[] = [
  { id: "for-you", label: "For You", mode: "wave" },
  {
    id: "late-night",
    label: "Late Night",
    mode: "curated",
    queries: ["The Weeknd After Hours", "Cigarettes After Sex Apocalypse", "Frank Ocean Nights", "The Marias No One Noticed"],
  },
  {
    id: "focus",
    label: "Focus",
    mode: "curated",
    queries: ["Tycho Awake", "Nils Frahm Says", "Bonobo Cirrus", "Boards of Canada Dayvan Cowboy"],
  },
  {
    id: "chill",
    label: "Chill",
    mode: "curated",
    queries: ["Tame Impala Borderline", "Men I Trust Show Me How", "Mac DeMarco Chamber of Reflection", "Clairo Sofia"],
  },
  {
    id: "energetic",
    label: "Energetic",
    mode: "curated",
    queries: ["Daft Punk Instant Crush", "The Strokes The Adults Are Talking", "Kaytranada 10%", "Dua Lipa Levitating"],
  },
  {
    id: "melancholy",
    label: "Melancholy",
    mode: "curated",
    queries: ["Radiohead Creep", "Mitski Washing Machine Heart", "Beach House Space Song", "Phoebe Bridgers Motion Sickness"],
  },
  { id: "discovery", label: "Discovery", mode: "discovery" },
];

export function DeskWaveHero({
  art,
  seedTracks = [],
  showPersonalize,
}: {
  art: string;
  width?: number;
  seedTracks?: Track[];
  showPersonalize?: boolean;
}) {
  const t = useT();
  const current = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const waveActive = useWaveActive();
  const loadingWave = useWave((s) => s.loading);
  const bestParts = usePlayer((s) => s.bestParts);
  const setBestParts = usePlayer((s) => s.setBestParts);

  const [mood, setMood] = useState<string>("for-you");
  const [moodBusy, setMoodBusy] = useState(false);
  const [selectedSeedId, setSelectedSeedId] = useState<string | null>(null);

  const cleanSeeds = seedTracks.filter((tr) => isCleanMusicTrack(tr)).slice(0, 4);
  const seeds = cleanSeeds.length ? cleanSeeds : seedTracks.slice(0, 4);
  const activeSeed = seeds.find((s) => s.id === selectedSeedId) ?? current ?? seeds[0];
  const coverUri = current?.artwork || activeSeed?.artwork || art;
  const coverRgb = useCoverColor(coverUri);
  const { accent, ink } = accentFromRgb(coverRgb, current?.id ?? coverUri);

  const showPause = (waveActive || Boolean(current)) && playing;
  const busy = loadingWave || moodBusy;

  const startFromMood = async (m: MoodDef) => {
    setMood(m.id);
    setSelectedSeedId(null);
    setMoodBusy(true);
    try {
      if (m.mode === "wave") {
        const ok = await useWave.getState().start();
        if (!ok && seeds.length) {
          await usePlayer.getState().playTracks(seeds, 0, { radio: true });
        }
        return;
      }
      if (m.mode === "discovery") {
        const prev = useSettings.getState().waveNovelty;
        useSettings.getState().set({ waveNovelty: "fresh" });
        const ok = await useWave.getState().start();
        if (!ok) {
          useSettings.getState().set({ waveNovelty: prev });
          const res = await search("Tame Impala Men I Trust Khruangbin");
          const clean = res.songs.filter((tr) => isCleanMusicTrack(tr));
          if (clean.length) await usePlayer.getState().playTracks(clean.slice(0, 20), 0, { radio: true });
        }
        return;
      }
      // Curated real-artist studio seed + YouTube Music radio expansion (zero Happy Birthday / Deep Work spam)
      const list = m.queries ?? [];
      const pick = list[Math.floor(Math.random() * list.length)] ?? list[0]!;
      const res = await search(pick);
      const clean = res.songs.filter((tr) => isCleanMusicTrack(tr));
      if (clean.length) {
        const seed = clean[0]!;
        let expanded: Track[] = [];
        try {
          expanded = (await upNext(seed.id)).filter((tr) => isCleanMusicTrack(tr));
        } catch {
          expanded = [];
        }
        const seen = new Set<string>([seed.id]);
        const merged = [seed];
        for (const tr of [...expanded, ...clean.slice(1)]) {
          if (!seen.has(tr.id)) {
            seen.add(tr.id);
            merged.push(tr);
          }
          if (merged.length >= 24) break;
        }
        await usePlayer.getState().playTracks(merged, 0, { radio: true });
      } else {
        await useWave.getState().start();
      }
    } catch {
      await useWave.getState().start();
    } finally {
      setMoodBusy(false);
    }
  };

  const startFromSeed = (track: Track) => {
    setSelectedSeedId(track.id);
    void usePlayer.getState().playTracks([track], 0, { radio: true });
  };

  const onPlay = () => {
    if (current) {
      usePlayer.getState().toggle();
    } else if (activeSeed) {
      startFromSeed(activeSeed);
    } else {
      void useWave.getState().start();
    }
  };

  return (
    <Rise style={{ paddingHorizontal: PAGE_PAD }}>
      <View style={styles.hero}>
        {/* Left: Full-width bold Your Radio + Mood Chips + Controls */}
        <View style={styles.left}>
          <View style={styles.eyebrowRow}>
            <Text style={[styles.eyebrow, { color: accent }]}>
              {bestParts ? "PERSONAL RADIO · BEST PARTS" : "PERSONAL RADIO"}
            </Text>
            {showPersonalize ? (
              <Press
                onPress={() => router.push("/onboarding")}
                scale="button"
                baseColor={whiteAlpha(0.08)}
                hoverColor={whiteAlpha(0.14)}
                style={styles.tastePill}
              >
                <Text style={[styles.tasteTxt, { color: accent }]}>Personalize taste →</Text>
              </Press>
            ) : null}
          </View>

          <View style={styles.titleBlock}>
            <Text style={styles.titleLine1}>Your</Text>
            <Text style={[styles.titleLine2, { color: accent }]}>Radio</Text>
          </View>

          {/* Direct Mood Selector */}
          <View style={styles.moodRow}>
            {MOODS.map((m) => {
              const on = mood === m.id && !selectedSeedId;
              return (
                <Press
                  key={m.id}
                  onPress={() => void startFromMood(m)}
                  scale="button"
                  baseColor={on ? accent : whiteAlpha(0.075)}
                  hoverColor={on ? accent : whiteAlpha(0.14)}
                  style={styles.moodChip}
                >
                  <Text style={[styles.moodTxt, on && { color: ink, fontWeight: "700" }]}>{m.label}</Text>
                </Press>
              );
            })}
          </View>

          {/* Play + Tune + Full | Best Parts */}
          <View style={styles.actions}>
            <Press
              onPress={onPlay}
              disabled={busy}
              haptic="light"
              scale="button"
              baseColor={accent}
              hoverColor={accent}
              style={styles.playBtn}
            >
              {busy ? (
                <ActivityIndicator size="small" color={ink} />
              ) : (
                <>
                  <AppIcon name={showPause ? "pause" : "play"} size={15} color={ink} />
                  <Text style={[styles.playTxt, { color: ink }]}>{showPause ? t("common.pause") : t("common.play")}</Text>
                </>
              )}
            </Press>

            <Press
              onPress={() => router.push("/wave-tune")}
              scale="button"
              baseColor={whiteAlpha(0.08)}
              hoverColor={whiteAlpha(0.14)}
              style={styles.iconPill}
              accessibilityLabel={t("wave.tune")}
            >
              <AppIcon name="options-outline" size={17} color={colors.white} />
            </Press>

            <View style={styles.modeSeg}>
              <Press
                onPress={() => setBestParts(false)}
                scale="button"
                baseColor={!bestParts ? accent : "transparent"}
                hoverColor={!bestParts ? accent : whiteAlpha(0.08)}
                style={styles.modeBtn}
              >
                <Text style={[styles.modeTxt, !bestParts && { color: ink, fontWeight: "700" }]}>Full</Text>
              </Press>
              <Press
                onPress={() => setBestParts(true)}
                scale="button"
                baseColor={bestParts ? accent : "transparent"}
                hoverColor={bestParts ? accent : whiteAlpha(0.08)}
                style={styles.modeBtn}
              >
                <Text style={[styles.modeTxt, bestParts && { color: ink, fontWeight: "700" }]}>Best Parts</Text>
              </Press>
            </View>

            <StudioSpectrumBars accent={accent} width={96} height={24} />
          </View>
        </View>

        {/* Right: Seed Song Picker ("Pick a song -> queue follows its vibe") */}
        {seeds.length > 0 ? (
          <View style={styles.seedPanel}>
            <View style={styles.seedHead}>
              <Text style={styles.seedLabel}>START RADIO FROM A SONG</Text>
              <Text style={styles.seedHint}>Next tracks follow your pick</Text>
            </View>
            <View style={styles.seedList}>
              {seeds.map((tr) => {
                const isSeed = current?.id === tr.id || selectedSeedId === tr.id;
                return (
                  <Press
                    key={tr.id}
                    onPress={() => startFromSeed(tr)}
                    scale="row"
                    baseColor={isSeed ? whiteAlpha(0.13) : whiteAlpha(0.045)}
                    hoverColor={whiteAlpha(0.11)}
                    style={[styles.seedRow, isSeed && { borderColor: accent }]}
                  >
                    <Artwork uri={tr.artwork} size={38} style={{ borderRadius: 7 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[styles.seedTitle, isSeed && { color: accent }]} numberOfLines={1}>
                        {tr.title}
                      </Text>
                      <Text style={styles.seedArtist} numberOfLines={1}>
                        {artistLine(tr.artists)}
                      </Text>
                    </View>
                    <AppIcon name="play" size={13} color={isSeed ? accent : colors.secondary} />
                  </Press>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    </Rise>
  );
}

const styles = StyleSheet.create({
  hero: {
    width: "100%",
    paddingTop: 6,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 28,
  },
  left: {
    flex: 1,
    minWidth: 320,
    gap: 11,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  tastePill: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: whiteAlpha(0.12),
    alignItems: "center",
    justifyContent: "center",
  },
  tasteTxt: { fontSize: 11.5, fontWeight: "700" },

  titleBlock: { gap: 0 },
  titleLine1: {
    fontSize: 48,
    lineHeight: 48,
    fontWeight: "800",
    letterSpacing: -1.6,
    color: colors.text,
  },
  titleLine2: {
    fontSize: 48,
    lineHeight: 50,
    fontWeight: "800",
    letterSpacing: -1.6,
  },

  moodRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  moodChip: {
    height: 30,
    paddingHorizontal: 13,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  moodTxt: {
    fontSize: 12.5,
    fontWeight: "600",
    color: colors.secondary,
  },

  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  playBtn: {
    height: 40,
    paddingHorizontal: 22,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  playTxt: { fontSize: 13.5, fontWeight: "700" },
  iconPill: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
    alignItems: "center",
    justifyContent: "center",
  },
  modeSeg: {
    flexDirection: "row",
    height: 40,
    padding: 3.5,
    borderRadius: 999,
    backgroundColor: whiteAlpha(0.065),
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
    alignItems: "center",
    gap: 2,
  },
  modeBtn: {
    height: 31,
    paddingHorizontal: 13,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  modeTxt: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.secondary,
  },

  seedPanel: {
    width: 370,
    maxWidth: "44%",
    borderRadius: 16,
    padding: 14,
    backgroundColor: whiteAlpha(0.04),
    borderWidth: 1,
    borderColor: whiteAlpha(0.085),
    gap: 10,
  },
  seedHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  seedLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 1.2,
    color: colors.secondary,
  },
  seedHint: {
    fontSize: 11,
    color: colors.tertiary,
  },
  seedList: { gap: 6 },
  seedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "transparent",
  },
  seedTitle: { fontSize: 13, fontWeight: "600", color: colors.text },
  seedArtist: { fontSize: 11.5, color: colors.secondary, marginTop: 1 },
});
