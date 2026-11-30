import { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Artwork, IconButton } from "../src/ui/components";
import { colors, radius, space, type, fontSize } from "../src/ui/theme";
import { useLibrary } from "../src/store/library";
import { usePlaylists } from "../src/store/playlists";

// what you listen to, from what the app remembers on the phone
export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const recent = useLibrary((s) => s.recent);
  const liked = useLibrary((s) => s.liked);
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists.length);

  const artists = useMemo(() => {
    const score = new Map<string, { count: number; artwork: string }>();
    for (const track of [...recent, ...liked]) {
      const name = track.artists[0]?.name;
      if (!name) continue;
      const entry = score.get(name) ?? { count: 0, artwork: track.artwork };
      entry.count += 1;
      score.set(name, entry);
    }
    return [...score.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 10);
  }, [recent, liked]);

  const minutes = Math.round(recent.reduce((sum, track) => sum + track.durationMs, 0) / 60000);

  const tiles: [string, string][] = [
    [String(recent.length), "fərqli mahnı dinlədin"],
    [`${minutes} dəq`, "son dinlədiklərin"],
    [String(liked.length), "bəyəndin"],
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
        <View style={styles.tiles}>
          {tiles.map(([value, label]) => (
            <View key={label} style={styles.tile}>
              <Text style={styles.value}>{value}</Text>
              <Text style={styles.label}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={[type.title, { marginTop: space(8), marginBottom: space(3) }]}>Ən çox dinlədiyin sənətçilər</Text>
        {artists.map(([name, entry], i) => (
          <View key={name} style={styles.artist}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Artwork uri={entry.artwork} size={48} round />
            <Text style={[type.body, { flex: 1, fontWeight: "600" }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={type.subhead}>{entry.count} mahnı</Text>
          </View>
        ))}
        {!artists.length ? <Text style={type.subhead}>Bir az dinlə, burada görünəcək.</Text> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "transparent" },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(2), paddingBottom: space(2) },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  tile: { width: "47.5%", padding: space(4), borderRadius: radius.lg, backgroundColor: colors.surface },
  value: { color: colors.text, fontSize: fontSize.stat, fontWeight: "700" },
  label: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2 },
  artist: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2) },
  rank: { width: 22, color: colors.secondary, fontSize: fontSize.body, fontWeight: "700", textAlign: "center" },
});
