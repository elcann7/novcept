import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { create } from "zustand";
import { Artwork, Icon, type IconName } from "./components";
import { colors, radius, space, type } from "./theme";
import type { Track } from "../services/types";
import { artistLine } from "../services/types";
import { useLibrary } from "../store/library";
import { usePlayer } from "../store/player";

// the "..." sheet of a song, from anywhere in the app
const useMenu = create<{ track: Track | null }>(() => ({ track: null }));

export const openTrackMenu = (track: Track) => useMenu.setState({ track });
const close = () => useMenu.setState({ track: null });

function Action({ icon, label, onPress, tint }: { icon: IconName; label: string; onPress: () => void; tint?: string }) {
  return (
    <Pressable
      onPress={() => {
        close();
        onPress();
      }}
      style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.elevated }]}
    >
      <Icon name={icon} size={21} color={tint ?? colors.text} />
      <Text style={[type.body, tint ? { color: tint } : null]}>{label}</Text>
    </Pressable>
  );
}

export function TrackMenuHost() {
  const track = useMenu((state) => state.track);
  const insets = useSafeAreaInsets();
  const liked = useLibrary((state) => (track ? state.liked.some((t) => t.id === track.id) : false));
  const saved = useLibrary((state) => (track ? Boolean(state.downloads[track.id]) : false));

  return (
    <Modal visible={Boolean(track)} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.scrim} onPress={close} />
      {track ? (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space(3) }]}>
          <View style={styles.grabber} />
          <View style={styles.header}>
            <Artwork uri={track.artwork} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={type.headline} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={type.subhead} numberOfLines={1}>
                {artistLine(track.artists)}
              </Text>
            </View>
          </View>
          <Action icon="play-forward" label="Növbəti çal" onPress={() => usePlayer.getState().playNext(track)} />
          <Action icon="list" label="Növbəyə əlavə et" onPress={() => usePlayer.getState().addToQueue(track)} />
          <Action icon="radio" label="Bu mahnıdan radio" onPress={() => usePlayer.getState().playTrack(track)} />
          <Action
            icon={liked ? "heart" : "heart-outline"}
            label={liked ? "Bəyənilənlərdən çıxar" : "Bəyən"}
            tint={liked ? colors.accent : undefined}
            onPress={() => useLibrary.getState().toggleLike(track)}
          />
          <Action
            icon={saved ? "trash-outline" : "arrow-down-circle-outline"}
            label={saved ? "Yükləməni sil" : "Yüklə"}
            onPress={() =>
              saved ? useLibrary.getState().removeDownload(track.id) : void useLibrary.getState().download(track)
            }
          />
          {track.artists[0]?.id ? (
            <Action
              icon="person-outline"
              label="Sənətçiyə keç"
              onPress={() => router.push(`/collection/artist/${track.artists[0].id}`)}
            />
          ) : null}
          {track.album?.id ? (
            <Action
              icon="disc-outline"
              label="Alboma keç"
              onPress={() => router.push(`/collection/album/${track.album!.id}`)}
            />
          ) : null}
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: space(2),
  },
  grabber: {
    alignSelf: "center",
    width: 38,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginBottom: space(3),
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingHorizontal: space(5),
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    marginBottom: space(1),
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(4),
    paddingHorizontal: space(5),
    paddingVertical: space(3.5),
  },
});
