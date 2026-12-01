import { useState } from "react";
import { Alert, FlatList, Platform, ScrollView, Share, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { BackButton, EmptyState, Icon, IconButton, PlayFab, TrackRow, heroTitleStyle } from "../../src/ui/components";
import { Press } from "../../src/ui/Press";
import { enterItem } from "../../src/ui/motion";
import { PlaylistCover } from "../../src/ui/PlaylistCover";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, formatTime, radius, space, type, whiteAlpha, screenBg } from "../../src/ui/theme";
import { artistLine } from "../../src/services/types";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { usePlaylists } from "../../src/store/playlists";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";
import { useSettings } from "../../src/store/settings";
import { useT } from "../../src/i18n";

function Chip({ icon, label, onPress, active }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Press
      scale="button"
      haptic="select"
      onPress={onPress}
      baseColor={active ? colors.text : whiteAlpha(0.1)}
      hoverColor={active ? colors.text : whiteAlpha(0.16)}
      style={styles.chip}
    >
      <Icon name={icon} size={16} color={active ? colors.bg : colors.text} />
      <Text style={[styles.chipText, active && { color: colors.bg }]}>{label}</Text>
    </Press>
  );
}

// one of your own playlists, spotify style
export default function PlaylistScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlist = usePlaylists((state) => state.playlists.find((item) => item.id === id));
  const owner = useSettings((state) => state.displayName);
  const downloads = useLibrary((s) => s.downloads);
  const downloading = useLibrary((s) => s.downloading);
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const desktop = useDesktop();
  usePageArtwork(desktop ? playlist?.tracks[0]?.artwork : undefined);

  if (!playlist)
    return (
      <View style={styles.root}>
        <EmptyState icon="musical-notes-outline" title={t("playlist.notFound")} />
      </View>
    );

  const tracks = playlist.tracks;
  const total = tracks.reduce((sum, track) => sum + track.durationMs, 0) / 1000;
  const savedCount = tracks.filter((track) => downloads[track.id]).length;
  const allSaved = tracks.length > 0 && savedCount === tracks.length;
  const busy = tracks.some((track) => downloading[track.id]);

  const play = (index: number, shuffle = false) => {
    if (!tracks.length) return;
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(tracks, index, { radio: true });
  };

  const remove = () => {
    const go = () => {
      usePlaylists.getState().remove(playlist.id);
      router.back();
    };
    if (Platform.OS === "web") return go();
    Alert.alert(t("playlist.delete"), t("playlist.deleteBody", { name: playlist.name }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: go },
    ]);
  };

  return (
    <View style={styles.root}>
      <View style={styles.ambient}>
        <AmbientBackground uri={tracks[0]?.artwork} dim={0.4} />
      </View>
      <FlatList
        data={tracks}
        keyExtractor={(track, i) => `${track.id}-${i}`}
        ListHeaderComponent={
          desktop ? (
            <View>
              <DeskPageHeader
                cover={<PlaylistCover playlist={playlist} size={220} />}
                kind={t("common.playlist")}
                title={playlist.name}
                meta={
                  <Text style={styles.deskMeta}>
                    {owner.trim() ? <Text style={{ color: colors.text, fontWeight: "700" }}>{`${owner} · `}</Text> : null}
                    {`${t("common.songs", { count: tracks.length })}${total ? `, ${t("common.min", { n: Math.round(total / 60) })}` : ""}${savedCount ? ` · ${t("playlist.downloadedCount", { count: savedCount })}` : ""}`}
                  </Text>
                }
              />
              {renaming ? (
                <View style={{ paddingHorizontal: 24 }}>
                  <TextInput
                    autoFocus
                    value={draft}
                    onChangeText={setDraft}
                    onSubmitEditing={() => {
                      usePlaylists.getState().rename(playlist.id, draft);
                      setRenaming(false);
                    }}
                    onBlur={() => setRenaming(false)}
                    style={styles.nameInput}
                    returnKeyType="done"
                  />
                </View>
              ) : null}
              <DeskActions>
                <PlayCircle onPress={() => play(0)} />
                <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} label={t("common.shuffle")} />
                <IconButton
                  name={allSaved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                  size={28}
                  color={allSaved ? colors.secondary : busy ? colors.tertiary : colors.secondary}
                  onPress={() => void useLibrary.getState().downloadAll(tracks)}
                  label={t("playlist.downloadAll")} haptic="success"
                />
                <Chip icon="add" label={t("common.add")} onPress={() => router.push(`/add-songs/${playlist.id}`)} />
                <Chip icon="swap-vertical" label={editing ? t("common.done") : t("playlist.edit")} active={editing} onPress={() => setEditing(!editing)} />
                <Chip
                  icon="pencil"
                  label={t("playlist.rename")}
                  onPress={() => {
                    setDraft(playlist.name);
                    setRenaming(true);
                  }}
                />
                <Chip
                  icon={playlist.pinned ? "pin" : "pin-outline"}
                  label={playlist.pinned ? t("playlist.unpin") : t("playlist.pin")}
                  active={playlist.pinned}
                  onPress={() => usePlaylists.getState().togglePin(playlist.id)}
                />
                <View style={{ flex: 1 }} />
                <IconButton name="trash-outline" size={22} color={colors.secondary} onPress={remove} label={t("common.delete")} />
              </DeskActions>
              {tracks.length && !editing ? <TrackTableHeader /> : null}
            </View>
          ) : (
          <View style={{ paddingTop: insets.top + space(12) }}>
            <View style={styles.coverBox}>
              <PlaylistCover playlist={playlist} size={240} />
            </View>
            <View style={styles.info}>
              {renaming ? (
                <TextInput
                  autoFocus
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={() => {
                    usePlaylists.getState().rename(playlist.id, draft);
                    setRenaming(false);
                  }}
                  onBlur={() => setRenaming(false)}
                  style={styles.nameInput}
                  returnKeyType="done"
                />
              ) : (
                <Text style={heroTitleStyle(playlist.name)} numberOfLines={2}>{playlist.name}</Text>
              )}
              {owner.trim() ? <Text style={styles.owner}>{owner}</Text> : null}
              <Text style={type.subhead}>
                {t("common.songs", { count: tracks.length })}{total ? ` · ${t("common.min", { n: Math.round(total / 60) })}` : ""}
                {savedCount ? ` · ${t("playlist.downloadedCount", { count: savedCount })}` : ""}
              </Text>
            </View>
            <View style={styles.actions}>
              <IconButton
                name={allSaved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                size={28}
                color={allSaved ? colors.secondary : busy ? colors.secondary : colors.text}
                onPress={() => void useLibrary.getState().downloadAll(tracks)}
                label={t("playlist.downloadAll")} haptic="success"
              />
              <IconButton
                name="share-outline"
                size={24}
                onPress={() =>
                  void Share.share({
                    message: `${playlist.name}\n${tracks.map((t) => `${t.title} — ${artistLine(t.artists)}`).join("\n")}`,
                  })
                }
                label={t("common.share")}
              />
              <IconButton name="trash-outline" size={24} onPress={remove} label={t("common.delete")} />
              <View style={{ flex: 1 }} />
              <IconButton name="shuffle" size={26} onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} />
              <PlayFab onPress={() => play(0)} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip icon="add" label={t("common.add")} onPress={() => router.push(`/add-songs/${playlist.id}`)} />
              <Chip icon="swap-vertical" label={editing ? t("common.done") : t("playlist.edit")} active={editing} onPress={() => setEditing(!editing)} />
              <Chip
                icon="pencil"
                label={t("playlist.rename")}
                onPress={() => {
                  setDraft(playlist.name);
                  setRenaming(true);
                }}
              />
              <Chip
                icon={playlist.pinned ? "pin" : "pin-outline"}
                label={playlist.pinned ? t("playlist.unpin") : t("playlist.pin")}
                active={playlist.pinned}
                onPress={() => usePlaylists.getState().togglePin(playlist.id)}
              />
            </ScrollView>
          </View>
          )
        }
        ListEmptyComponent={
          <EmptyState icon="add-circle-outline" title={t("playlist.emptyTitle")} body={t("playlist.emptyBody")} />
        }
        renderItem={({ item, index }) =>
          editing ? (
            <View style={styles.editRow}>
              <IconButton name="remove-circle-outline" size={22} color={colors.danger} onPress={() => usePlaylists.getState().removeTrack(playlist.id, index)} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={type.body} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={type.subhead} numberOfLines={1}>
                  {artistLine(item.artists)} · {formatTime(item.durationMs / 1000)}
                </Text>
              </View>
              <IconButton name="chevron-up" size={20} disabled={index === 0} onPress={() => usePlaylists.getState().moveTrack(playlist.id, index, index - 1)} />
              <IconButton
                name="chevron-down"
                size={20}
                disabled={index === tracks.length - 1}
                onPress={() => usePlaylists.getState().moveTrack(playlist.id, index, index + 1)}
              />
            </View>
          ) : (
            <TrackRow track={item} index={index} enter={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
          )
        }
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
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  coverBox: { alignItems: "center" },
  info: { paddingHorizontal: space(4), marginTop: space(5), gap: 4 },
  deskMeta: { ...type.subhead, fontWeight: "500" },
  owner: { ...type.subhead, color: colors.text, fontWeight: "700" },
  nameInput: { ...type.title, paddingVertical: 0 },
  actions: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), marginTop: space(3) },
  chips: { gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  chip: { flexDirection: "row", alignItems: "center", gap: space(1.5), height: 36, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: whiteAlpha(0.1) },
  chipText: { ...type.subhead, color: colors.text, fontWeight: "700" },
  editRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2) },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
