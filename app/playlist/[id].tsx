import { useState } from "react";
import { Alert, FlatList, Platform, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { EmptyState, Icon, IconButton, TrackRow } from "../../src/ui/components";
import { PlaylistCover } from "../../src/ui/PlaylistCover";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, formatTime, radius, space, type, whiteAlpha, blackAlpha, fontSize, screenBg } from "../../src/ui/theme";
import { artistLine } from "../../src/services/types";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { usePlaylists } from "../../src/store/playlists";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";
import { useSettings } from "../../src/store/settings";

function Chip({ icon, label, onPress, active }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && { backgroundColor: colors.text }]}>
      <Icon name={icon} size={16} color={active ? colors.bg : colors.text} />
      <Text style={[styles.chipText, active && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

// one of your own playlists, spotify style
export default function PlaylistScreen() {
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
        <EmptyState icon="musical-notes-outline" title="Playlist tapılmadı" />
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
    Alert.alert("Playlisti sil", `“${playlist.name}” silinsin?`, [
      { text: "Ləğv et", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: go },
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
                kind="Playlist"
                title={playlist.name}
                meta={
                  <Text style={styles.deskMeta}>
                    {owner.trim() ? <Text style={{ color: colors.text, fontWeight: "700" }}>{`${owner} · `}</Text> : null}
                    {`${tracks.length} mahnı${total ? `, ${Math.round(total / 60)} dəq` : ""}${savedCount ? ` · ${savedCount} yüklənib` : ""}`}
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
                <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} label="Qarışdır" />
                <IconButton
                  name={allSaved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                  size={28}
                  color={allSaved ? colors.secondary : busy ? colors.tertiary : colors.secondary}
                  onPress={() => void useLibrary.getState().downloadAll(tracks)}
                  label="Download all"
                />
                <Chip icon="add" label="Əlavə et" onPress={() => router.push(`/add-songs/${playlist.id}`)} />
                <Chip icon="swap-vertical" label={editing ? "Hazır" : "Redaktə"} active={editing} onPress={() => setEditing(!editing)} />
                <Chip
                  icon="pencil"
                  label="Adı dəyiş"
                  onPress={() => {
                    setDraft(playlist.name);
                    setRenaming(true);
                  }}
                />
                <Chip
                  icon={playlist.pinned ? "pin" : "pin-outline"}
                  label={playlist.pinned ? "Sancmanı çıxart" : "Sanc"}
                  active={playlist.pinned}
                  onPress={() => usePlaylists.getState().togglePin(playlist.id)}
                />
                <View style={{ flex: 1 }} />
                <IconButton name="trash-outline" size={22} color={colors.secondary} onPress={remove} label="Delete" />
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
                <Text style={type.title}>{playlist.name}</Text>
              )}
              {owner.trim() ? <Text style={styles.owner}>{owner}</Text> : null}
              <Text style={type.subhead}>
                {tracks.length} mahnı{total ? ` · ${Math.round(total / 60)} dəq` : ""}
                {savedCount ? ` · ${savedCount} yüklənib` : ""}
              </Text>
            </View>
            <View style={styles.actions}>
              <IconButton
                name={allSaved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                size={28}
                color={allSaved ? colors.secondary : busy ? colors.secondary : colors.text}
                onPress={() => void useLibrary.getState().downloadAll(tracks)}
                label="Download all"
              />
              <IconButton
                name="share-outline"
                size={24}
                onPress={() =>
                  void Share.share({
                    message: `${playlist.name}\n${tracks.map((t) => `${t.title} — ${artistLine(t.artists)}`).join("\n")}`,
                  })
                }
                label="Share"
              />
              <IconButton name="trash-outline" size={24} onPress={remove} label="Delete" />
              <View style={{ flex: 1 }} />
              <IconButton name="shuffle" size={26} onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} />
              <Pressable onPress={() => play(0)} style={styles.play}>
                <Icon name="play" size={26} color={colors.onAccent} />
              </Pressable>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip icon="add" label="Əlavə et" onPress={() => router.push(`/add-songs/${playlist.id}`)} />
              <Chip icon="swap-vertical" label={editing ? "Hazır" : "Redaktə"} active={editing} onPress={() => setEditing(!editing)} />
              <Chip
                icon="pencil"
                label="Adı dəyiş"
                onPress={() => {
                  setDraft(playlist.name);
                  setRenaming(true);
                }}
              />
              <Chip
                icon={playlist.pinned ? "pin" : "pin-outline"}
                label={playlist.pinned ? "Sancmanı çıxart" : "Sanc"}
                active={playlist.pinned}
                onPress={() => usePlaylists.getState().togglePin(playlist.id)}
              />
            </ScrollView>
          </View>
          )
        }
        ListEmptyComponent={
          <EmptyState icon="add-circle-outline" title="Playlist boşdur" body="“Əlavə et” ilə axtar, ya da hər mahnının menyusundan “Playlistə əlavə et”." />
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
            <TrackRow track={item} index={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
          )
        }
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
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  coverBox: { alignItems: "center" },
  info: { paddingHorizontal: space(4), marginTop: space(5), gap: 4 },
  deskMeta: { color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "500" },
  owner: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "700" },
  nameInput: { color: colors.text, fontSize: fontSize.title, fontWeight: "700", paddingVertical: 0 },
  actions: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), marginTop: space(3) },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  chips: { gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  chip: { flexDirection: "row", alignItems: "center", gap: space(1.5), height: 36, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: whiteAlpha(0.1) },
  chipText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "700" },
  editRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), paddingVertical: space(2) },
  back: { position: "absolute", left: space(2) },
  backButton: { backgroundColor: blackAlpha(0.35), borderRadius: 20, width: 38, height: 38 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
