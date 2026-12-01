import { ScrollView, Share, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { SquareArtwork } from "../src/ui/SquareArtwork";
import { useTrackMenu } from "../src/ui/TrackMenu";
import { CenterCard } from "../src/ui/desktop/Panels";
import { colors, space, type, whiteAlpha } from "../src/ui/theme";
import { artistLine } from "../src/services/types";
import { useLibrary } from "../src/store/library";
import { usePlayer } from "../src/store/player";
import { useT } from "../src/i18n";

function Action({ icon, label, onPress, tint, haptic }: { icon: IconName; label: string; onPress: () => void; tint?: string; haptic?: "select" | "success" }) {
  return (
    <Press scale={1} haptic={haptic ?? "select"} onPress={onPress} hoverColor={whiteAlpha(0.06)} style={styles.action}>
      <Icon name={icon} size={21} color={tint ?? colors.text} />
      <Text style={[type.body, styles.label, tint ? { color: tint } : null]}>{label}</Text>
    </Press>
  );
}

/** close every sheet / modal, then open a page on the main stack */
function goTo(path: string) {
  if (router.canDismiss()) router.dismissAll();
  setTimeout(() => router.push(path as never), 30);
}

export default function TrackMenuScreen() {
  return (
    <CenterCard width={460}>
      <TrackMenuContent />
    </CenterCard>
  );
}

function TrackMenuContent() {
  const t = useT();
  const track = useTrackMenu((state) => state.track);
  const insets = useSafeAreaInsets();
  const liked = useLibrary((s) => (track ? s.liked.some((t) => t.id === track.id) : false));
  const saved = useLibrary((s) => (track ? Boolean(s.downloads[track.id]) : false));
  const disliked = useLibrary((s) => (track ? Boolean(s.disliked[track.id]) : false));
  const busy = useLibrary((s) => (track ? Boolean(s.downloading[track.id]) : false));
  if (!track) return null;

  const close = () => router.back();
  const run = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <ScrollView style={styles.root} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ paddingBottom: insets.bottom + space(4) }}>
      <View style={styles.header}>
        <SquareArtwork track={track} size={54} />
        <View style={{ flex: 1 }}>
          <Text style={type.headline} numberOfLines={1}>
            {track.title}
          </Text>
          <Text style={type.subhead} numberOfLines={1}>
            {[artistLine(track.artists), track.album?.name].filter(Boolean).join(" • ")}
          </Text>
        </View>
      </View>
      <Action
        icon={liked ? "heart" : "heart-outline"}
        label={liked ? t("trackMenu.unlike") : t("common.like")}
        tint={liked ? colors.accent : undefined}
        haptic={liked ? "select" : "success"}
        onPress={() => useLibrary.getState().toggleLike(track)}
      />
      <Action
        icon={disliked ? "arrow-undo-outline" : "thumbs-down-outline"}
        label={disliked ? t("trackMenu.undislike") : t("trackMenu.dislike")}
        onPress={run(() => (disliked ? useLibrary.getState().undislike(track) : usePlayer.getState().dislike(track)))}
      />
      <Action icon="add-circle-outline" label={t("trackMenu.addToPlaylist")} haptic="success" onPress={() => router.push("/add-to-playlist")} />
      <Action
        icon={saved ? "trash-outline" : "arrow-down-circle-outline"}
        label={busy ? t("trackMenu.downloading") : saved ? t("trackMenu.removeDownload") : t("common.download")}
        onPress={run(() =>
          saved ? useLibrary.getState().removeDownload(track.id) : void useLibrary.getState().download(track),
        )}
      />
      <Action icon="play-skip-forward" label={t("trackMenu.playNext")} onPress={run(() => usePlayer.getState().playNext(track))} />
      <Action icon="list" label={t("trackMenu.addToQueue")} onPress={run(() => usePlayer.getState().addToQueue(track))} />
      <Action icon="radio" label={t("trackMenu.startRadio")} onPress={run(() => void usePlayer.getState().playTrack(track))} />
      <Action
        icon="share-outline"
        label={t("common.share")}
        onPress={() =>
          void Share.share({
            message: `${track.title} — ${artistLine(track.artists)}\nhttps://music.youtube.com/watch?v=${track.id}`,
          })
        }
      />
      {track.artists[0]?.id ? (
        <Action icon="person-outline" label={t("trackMenu.goArtist")} onPress={() => goTo(`/collection/artist/${track.artists[0].id}`)} />
      ) : null}
      {track.album?.id ? (
        <Action icon="disc-outline" label={t("trackMenu.goAlbum")} onPress={() => goTo(`/collection/album/${track.album!.id}`)} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingHorizontal: space(5),
    paddingTop: space(6),
    paddingBottom: space(4),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    marginBottom: space(1),
  },
  action: { flexDirection: "row", alignItems: "center", gap: space(4), paddingHorizontal: space(5), paddingVertical: space(3.5) },
  label: { fontWeight: "500" },
});
