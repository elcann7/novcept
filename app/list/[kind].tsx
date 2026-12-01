import { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import type { Track } from "../../src/services/types";
import { EmptyState, Icon, IconButton, TrackRow, type IconName } from "../../src/ui/components";
import { LikedCover } from "../../src/ui/PlaylistCover";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type, blackAlpha, fontSize, screenBg } from "../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";

type Kind = "liked" | "downloads" | "recent";

const META: Record<Kind, { title: string; gradient: [string, string]; icon: IconName; empty: string }> = {
  liked: { title: "Bəyənilən mahnılar", gradient: [colors.elevated, colors.bg], icon: "heart", empty: "Pleyerdəki ürəyə toxun, mahnı burada görünəcək." },
  downloads: { title: "Yükləmələr", gradient: [colors.elevated, colors.bg], icon: "arrow-down-circle", empty: "Mahnının menyusundan “Yüklə” seç: internetsiz də çalacaq." },
  recent: { title: "Son dinlənilənlər", gradient: [colors.elevated, colors.bg], icon: "time", empty: "Hələ heç nə dinləməmisən." },
};

const formatBytes = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

// liked songs, downloads and history as one playlist-like page
export default function ListScreen() {
  const { kind: raw } = useLocalSearchParams<{ kind: Kind }>();
  const kind: Kind = raw === "downloads" || raw === "recent" ? raw : "liked";
  const meta = META[kind];
  const insets = useSafeAreaInsets();
  const liked = useLibrary((s) => s.liked);
  const downloads = useLibrary((s) => s.downloads);
  const recent = useLibrary((s) => s.recent);
  const saved = useMemo(() => Object.values(downloads).sort((a, b) => b.savedAt - a.savedAt), [downloads]);
  const tracks: Track[] = kind === "liked" ? liked : kind === "downloads" ? saved.map((d) => d.track) : recent;
  const bytes = saved.reduce((sum, d) => sum + d.bytes, 0);
  const desktop = useDesktop();
  usePageArtwork(desktop ? tracks[0]?.artwork : undefined);

  const play = (index: number, shuffle = false) => {
    if (!tracks.length) return;
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(tracks, index, { radio: kind !== "downloads" });
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={tracks}
        keyExtractor={(track) => track.id}
        ListHeaderComponent={
          desktop ? (
            <View>
              <DeskPageHeader
                cover={
                  kind === "liked" ? (
                    <LikedCover size={220} />
                  ) : (
                    <View style={[styles.badge, { backgroundColor: meta.gradient[0], width: 220, height: 220 }]}>
                      <Icon name={meta.icon} size={88} />
                    </View>
                  )
                }
                kind="Playlist"
                title={meta.title}
                meta={
                  <Text style={{ color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "500" }}>
                    {tracks.length} mahnı{kind === "downloads" && bytes ? ` · ${formatBytes(bytes)}` : ""}
                  </Text>
                }
              />
              {tracks.length ? (
                <>
                  <DeskActions>
                    <PlayCircle onPress={() => play(0)} />
                    <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * tracks.length), true)} label="Qarışdır" />
                  </DeskActions>
                  <TrackTableHeader />
                </>
              ) : null}
            </View>
          ) : (
          <View>
            <LinearGradient colors={meta.gradient} style={[styles.hero, { paddingTop: insets.top + space(14) }]}>
              {kind === "liked" ? (
                <LikedCover size={180} />
              ) : (
                <View style={[styles.badge, { backgroundColor: meta.gradient[0] }]}>
                  <Icon name={meta.icon} size={72} />
                </View>
              )}
              <Text style={[type.largeTitle, styles.title]}>{meta.title}</Text>
              <Text style={type.subhead}>
                {tracks.length} mahnı{kind === "downloads" && bytes ? ` · ${formatBytes(bytes)} telefonda` : ""}
              </Text>
            </LinearGradient>
            {tracks.length ? (
              <View style={styles.actions}>
                <IconButton
                  name="shuffle"
                  size={26}
                  color={usePlayer.getState().shuffle ? colors.accent : colors.text}
                  onPress={() => play(Math.floor(Math.random() * tracks.length), true)}
                />
                <Pressable onPress={() => play(0)} style={styles.play}>
                  <Icon name="play" size={26} color={colors.onAccent} />
                </Pressable>
              </View>
            ) : null}
          </View>
          )
        }
        ListEmptyComponent={<EmptyState icon={meta.icon} title="Burada hələ heç nə yoxdur" body={meta.empty} />}
        renderItem={({ item, index }) => <TrackRow track={item} index={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
      {desktop ? null : (
        <View style={[styles.back, { top: insets.top + space(1) }]}>
          <IconButton name="chevron-back" size={24} onPress={() => router.back()} style={styles.backButton} label="Back" />
        </View>
      )}
      <View style={[styles.mini, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  hero: { alignItems: "center", paddingBottom: space(4), paddingHorizontal: space(6) },
  badge: { width: 180, height: 180, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  title: { marginTop: space(5), textAlign: "center" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: space(4), paddingHorizontal: space(4), paddingBottom: space(2) },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  back: { position: "absolute", left: space(2) },
  backButton: { backgroundColor: blackAlpha(0.35), borderRadius: 20, width: 38, height: 38 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
