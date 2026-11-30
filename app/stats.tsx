import { useState, type ComponentType } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Artwork, IconButton } from "../src/ui/components";
import { colors, radius, space, type, fontSize, screenBg } from "../src/ui/theme";
import { useLibrary } from "../src/store/library";
import { usePlaylists } from "../src/store/playlists";
import { useListening, type Range } from "../src/store/plays";

// the system's own segmented control (its typings predate react 19's class types)
const SegmentedControl = NativeSegmentedControl as unknown as ComponentType<SegmentedControlProps>;

const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "Həftə" },
  { id: "month", label: "Ay" },
  { id: "all", label: "Hamısı" },
];

const minutesLabel = (ms: number) => {
  const minutes = Math.round(ms / 60000);
  return minutes >= 600 ? `${Math.round(minutes / 60)} saat` : `${minutes} dəq`;
};

// what you listen to, from the real listening log (src/store/plays.ts)
export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<Range>("week");
  const listening = useListening(range);
  const liked = useLibrary((s) => s.liked.length);
  const disliked = useLibrary((s) => Object.keys(s.disliked).length);
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists.length);

  const tiles: [string, string][] = [
    [minutesLabel(listening.totalMs), "dinlədin"],
    [String(listening.plays), "mahnı"],
    [String(liked), "bəyəndin"],
    [String(disliked), "bəyənmədin"],
    [String(downloads), "yüklədin"],
    [String(playlists), "playlist"],
  ];

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label="Back" />
        <Text style={type.headline}>Dinləmə statistikası</Text>
        <View style={{ width: 38 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: insets.bottom + space(10) }}>
        <SegmentedControl
          values={RANGES.map((r) => r.label)}
          selectedIndex={RANGES.findIndex((r) => r.id === range)}
          onChange={(event) => setRange(RANGES[event.nativeEvent.selectedSegmentIndex]?.id ?? "week")}
          appearance="dark"
          tintColor={colors.accent}
          fontStyle={{ color: colors.text }}
          activeFontStyle={{ color: colors.onAccent }}
          style={styles.segmented}
        />
        <View style={styles.tiles}>
          {tiles.map(([value, label]) => (
            <View key={label} style={styles.tile}>
              <Text style={styles.value}>{value}</Text>
              <Text style={styles.label}>{label}</Text>
            </View>
          ))}
        </View>

        {listening.tracks.length ? (
          <>
            <Text style={[type.title, { marginTop: space(8), marginBottom: space(3) }]}>Ən çox dinlədiyin mahnılar</Text>
            {listening.tracks.map((track, i) => (
              <View key={track.trackId} style={styles.row}>
                <Text style={styles.rank}>{i + 1}</Text>
                <Artwork uri={track.artwork} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={[type.body, { fontWeight: "600" }]} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={type.subhead} numberOfLines={1}>
                    {track.artist}
                  </Text>
                </View>
                <Text style={type.subhead}>{track.plays}×</Text>
              </View>
            ))}
          </>
        ) : null}

        {listening.artists.length ? (
          <>
            <Text style={[type.title, { marginTop: space(8), marginBottom: space(3) }]}>Ən çox dinlədiyin sənətçilər</Text>
            {listening.artists.map((artist, i) => (
              <View key={artist.artist} style={styles.row}>
                <Text style={styles.rank}>{i + 1}</Text>
                <Artwork uri={artist.artwork} size={48} round />
                <Text style={[type.body, { flex: 1, fontWeight: "600" }]} numberOfLines={1}>
                  {artist.artist}
                </Text>
                <Text style={type.subhead}>{minutesLabel(artist.listenedMs)}</Text>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(2), paddingBottom: space(2) },
  segmented: { marginBottom: space(4) },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  tile: { width: "47.5%", padding: space(4), borderRadius: radius.lg, backgroundColor: colors.surface },
  value: { color: colors.text, fontSize: fontSize.stat, fontWeight: "700" },
  label: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2) },
  rank: { width: 22, color: colors.secondary, fontSize: fontSize.body, fontWeight: "700", textAlign: "center" },
});
