import { useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { PlaylistCover } from "../src/ui/PlaylistCover";
import { useTrackMenu } from "../src/ui/TrackMenu";
import { CenterCard } from "../src/ui/desktop/Panels";
import { colors, radius, space, type, whiteAlpha } from "../src/ui/theme";
import { usePlaylists } from "../src/store/playlists";
import { useT } from "../src/i18n";

// choose a playlist for the song from the track menu (or make a new one)
export default function AddToPlaylistScreen() {
  return (
    <CenterCard width={460}>
      <AddToPlaylistContent />
    </CenterCard>
  );
}

function AddToPlaylistContent() {
  const t = useT();
  const track = useTrackMenu((state) => state.track);
  const playlists = usePlaylists((state) => state.playlists);
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  if (!track) return null;

  const done = () => {
    if (router.canDismiss()) router.dismiss(2);
    else router.back();
  };

  return (
    <View style={[styles.root, { paddingBottom: insets.bottom }]}>
      <Text style={[type.title, styles.title]}>{t("addToPlaylist.title")}</Text>
      {creating ? (
        <View style={styles.createRow}>
          <TextInput
            autoFocus
            value={name}
            onChangeText={setName}
            placeholder={t("create.namePlaceholder")}
            placeholderTextColor={colors.secondary}
            style={styles.input}
            onSubmitEditing={() => {
              const playlist = usePlaylists.getState().create(name, [track]);
              if (playlist) done();
            }}
            returnKeyType="done"
          />
          <Press
            scale="button"
            haptic="success"
            onPress={() => {
              usePlaylists.getState().create(name, [track]);
              done();
            }}
            baseColor={colors.text}
            hoverColor="#E6E6E6"
            style={styles.save}
          >
            <Text style={styles.saveText}>{t("common.create")}</Text>
          </Press>
        </View>
      ) : (
        <Press scale="button" haptic="select" onPress={() => setCreating(true)} baseColor={colors.text} hoverColor="#E6E6E6" style={styles.newButton}>
          <Icon name="add" size={20} color={colors.bg} />
          <Text style={styles.newText}>{t("create.newPlaylist")}</Text>
        </Press>
      )}
      <FlatList
        style={styles.list}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        contentContainerStyle={{ paddingBottom: space(2) }}
        data={playlists}
        keyExtractor={(playlist) => playlist.id}
        renderItem={({ item }) => {
          const has = item.tracks.some((t) => t.id === track.id);
          return (
            <Press
              scale="row"
              haptic="success"
              disabled={has}
              onPress={() => {
                usePlaylists.getState().addTracks(item.id, [track]);
                done();
              }}
              hoverColor={whiteAlpha(0.06)}
              style={styles.row}
            >
              <PlaylistCover playlist={item} size={56} />
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={type.subhead}>{t("common.songs", { count: item.tracks.length })}</Text>
              </View>
              {has ? <Icon name="checkmark-circle" size={22} color={colors.secondary} /> : null}
            </Press>
          );
        }}
        ListEmptyComponent={<Text style={[type.subhead, styles.empty]}>{t("addToPlaylist.empty")}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingTop: space(6) },
  list: { flex: 1 },
  title: { textAlign: "center", marginBottom: space(4), flexShrink: 0 },
  newButton: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: space(1.5),
    paddingHorizontal: space(5),
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    marginBottom: space(4),
    flexShrink: 0,
  },
  newText: { ...type.bodyStrong, color: colors.bg, fontWeight: "700" },
  createRow: { flexDirection: "row", gap: space(2), paddingHorizontal: space(5), marginBottom: space(4) },
  input: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    paddingHorizontal: space(3),
    ...type.body,
    fontSize: 16,
    backgroundColor: whiteAlpha(0.1),
  },
  save: { height: 44, paddingHorizontal: space(4), borderRadius: radius.md, backgroundColor: colors.text, justifyContent: "center" },
  saveText: { ...type.bodyStrong, color: colors.bg, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(5), paddingVertical: space(2) },
  empty: { textAlign: "center", marginTop: space(6) },
});
