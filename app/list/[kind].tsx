import { useMemo } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import type { Track } from "../../src/services/types";
import { BackButton, EmptyState, Icon, IconButton, PlayFab, TrackRow, type IconName } from "../../src/ui/components";
import { LikedCover } from "../../src/ui/PlaylistCover";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type, screenBg } from "../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";
import { useT, type Key } from "../../src/i18n";

type Kind = "liked" | "downloads" | "recent";

const META: Record<Kind, { title: Key; gradient: [string, string]; icon: IconName; empty: Key }> = {
  liked: { title: "lib.likedSongs", gradient: [colors.elevated, colors.bg], icon: "heart", empty: "list.likedEmpty" },
  downloads: { title: "lib.downloads", gradient: [colors.elevated, colors.bg], icon: "arrow-down-circle", empty: "list.downloadsEmpty" },
  recent: { title: "home.recent", gradient: [colors.elevated, colors.bg], icon: "time", empty: "list.recentEmpty" },
};

const formatBytes = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`);

// liked songs, downloads and history as one playlist-like page
export default function ListScreen() {
  const t = useT();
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
                kind={t("common.playlist")}
                title={t(meta.title)}
                meta={
                  <Text style={[type.subhead, { fontWeight: "500" }]}>
                    {t("common.songs", { count: tracks.length })}{kind === "downloads" && bytes ? ` · ${formatBytes(bytes)}` : ""}
                  </Text>
                }
              />
              {tracks.length ? (
                <>
                  <DeskActions>
                    <PlayCircle onPress={() => play(0)} />
                    <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * tracks.length), true)} label={t("common.shuffle")} />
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
              <Text style={[type.largeTitle, styles.title]}>{t(meta.title)}</Text>
              <Text style={type.subhead}>
                {t("common.songs", { count: tracks.length })}{kind === "downloads" && bytes ? ` · ${t("list.onDevice", { size: formatBytes(bytes) })}` : ""}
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
                <PlayFab onPress={() => play(0)} />
              </View>
            ) : null}
          </View>
          )
        }
        ListEmptyComponent={<EmptyState icon={meta.icon} title={t("list.emptyTitle")} body={t(meta.empty)} />}
        renderItem={({ item, index }) => <TrackRow track={item} index={index} enter={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
      {desktop ? null : (
        <BackButton top={insets.top + space(1)} />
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
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
