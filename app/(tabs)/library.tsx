import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Track } from "../../src/services/types";
import { Chip, EmptyState, Icon, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type } from "../../src/ui/theme";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";

type Tab = "liked" | "downloads" | "recent";

const formatBytes = (bytes: number) =>
  bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>("liked");
  const liked = useLibrary((s) => s.liked);
  const downloads = useLibrary((s) => s.downloads);
  const recent = useLibrary((s) => s.recent);

  const downloaded = useMemo(
    () => Object.values(downloads).sort((a, b) => b.savedAt - a.savedAt),
    [downloads],
  );
  const tracks: Track[] =
    tab === "liked" ? liked : tab === "downloads" ? downloaded.map((d) => d.track) : recent;
  const bytes = downloaded.reduce((sum, d) => sum + d.bytes, 0);

  const play = (index: number, shuffle = false) => {
    if (!tracks.length) return;
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(tracks, index, { radio: tab !== "downloads" });
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(3) }]}>
      <Text style={[type.largeTitle, styles.title]}>Kitabxana</Text>
      <View style={styles.tabs}>
        <Chip label={`Bəyənilənlər${liked.length ? ` · ${liked.length}` : ""}`} active={tab === "liked"} onPress={() => setTab("liked")} />
        <Chip label={`Yükləmələr${downloaded.length ? ` · ${downloaded.length}` : ""}`} active={tab === "downloads"} onPress={() => setTab("downloads")} />
        <Chip label="Son" active={tab === "recent"} onPress={() => setTab("recent")} />
      </View>

      <FlatList
        data={tracks}
        keyExtractor={(track) => track.id}
        contentContainerStyle={{ paddingBottom: BOTTOM_SPACE }}
        ListHeaderComponent={
          tracks.length ? (
            <View style={styles.actions}>
              <Pressable onPress={() => play(0)} style={[styles.action, { backgroundColor: colors.accent }]}>
                <Icon name="play" size={18} color={colors.bg} />
                <Text style={[styles.actionText, { color: colors.bg }]}>Çal</Text>
              </Pressable>
              <Pressable onPress={() => play(Math.floor(Math.random() * tracks.length), true)} style={styles.action}>
                <Icon name="shuffle" size={18} color={colors.text} />
                <Text style={styles.actionText}>Qarışdır</Text>
              </Pressable>
              {tab === "downloads" ? <Text style={styles.size}>{formatBytes(bytes)} · telefonda</Text> : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          tab === "liked" ? (
            <EmptyState icon="heart-outline" title="Hələ bəyəndiyin mahnı yoxdur" body="Pleyerdəki ürəyə toxun, mahnı burada görünəcək." />
          ) : tab === "downloads" ? (
            <EmptyState icon="arrow-down-circle-outline" title="Yüklənmiş mahnı yoxdur" body="Mahnının menyusunda “Yüklə” seç — internetsiz də çalacaq." />
          ) : (
            <EmptyState icon="time-outline" title="Hələ heç nə dinləməmisən" />
          )
        }
        renderItem={({ item, index }) => (
          <TrackRow track={item} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { paddingHorizontal: space(4), marginBottom: space(3) },
  tabs: { flexDirection: "row", gap: space(2), paddingHorizontal: space(4), marginBottom: space(2) },
  actions: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    paddingHorizontal: space(4),
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.elevated,
  },
  actionText: { color: colors.text, fontSize: 15, fontWeight: "700" },
  size: { marginLeft: "auto", color: colors.tertiary, fontSize: 13 },
});
