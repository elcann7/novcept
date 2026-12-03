import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { Text } from "../ui/Text";
import { Icon } from "../ui/components";
import { Press } from "../ui/Press";
import { SquareArtwork } from "../ui/SquareArtwork";
import { openTrackMenu } from "../ui/TrackMenu";
import { enterItem } from "../ui/motion";
import { colors, whiteAlpha } from "../ui/theme";
import { artistLine, type Track } from "../services/types";
import { withSquareArt } from "../services/squareArt";
import { usePlayer } from "../store/player";
import { useLibrary } from "../store/library";
import { useForYou } from "../store/forYou";

/**
 * Novcept-PC's companion card: UP NEXT when the queue has songs after the current one,
 * otherwise RECENTLY PLAYED (and SELECTED FOR YOU on a fresh install). up to four compact rows.
 */
export function UpNextCard() {
  const queue = usePlayer((state) => state.queue);
  const index = usePlayer((state) => state.index);
  const current = queue[index];
  const playing = usePlayer((state) => state.playing);
  const recent = useLibrary((state) => state.recent);
  const forYou = useForYou((state) => state.tracks);

  const upcoming = queue.slice(index + 1, index + 5);
  const mode: "queue" | "recent" | "picks" = upcoming.length ? "queue" : recent.length ? "recent" : "picks";
  const items: Track[] = mode === "queue" ? upcoming : mode === "recent" ? recent.slice(0, 4) : forYou.slice(0, 4);
  const eyebrow = mode === "queue" ? "UP NEXT" : mode === "recent" ? "RECENTLY PLAYED" : "SELECTED FOR YOU";

  const onRow = (i: number) => {
    if (mode === "queue") void usePlayer.getState().jumpTo(index + 1 + i);
    else void usePlayer.getState().playTracks(withSquareArt(items), i, { radio: true });
  };

  return (
    <Animated.View entering={enterItem(2)} style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.eyebrow}>{eyebrow}</Text>
        {mode !== "picks" ? (
          <Press
            scale="button"
            haptic="select"
            hitSlop={8}
            onPress={() => router.push(mode === "queue" ? "/player" : "/profile")}
            style={styles.link}
          >
            <Text style={styles.linkText}>{mode === "queue" ? "Queue" : "History"}</Text>
            <Icon name="chevron-forward" size={13} color={colors.tertiary} />
          </Press>
        ) : null}
      </View>

      {items.length ? (
        items.map((track, i) => {
          const active = current?.id === track.id;
          return (
            <Press
              key={`${track.id}-${i}`}
              scale="row"
              onPress={() => onRow(i)}
              onLongPress={() => openTrackMenu(track)}
              hoverColor={whiteAlpha(0.06)}
              style={styles.row}
            >
              <SquareArtwork track={track} size={40} style={styles.thumb} />
              <View style={styles.text}>
                <Text style={[styles.title, active && { color: colors.text }]} numberOfLines={1}>
                  {track.title}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                  {artistLine(track.artists)}
                </Text>
              </View>
              <View style={styles.play}>
                <Icon name={active && playing ? "pause" : "play"} size={11} color={colors.bg} />
              </View>
            </Press>
          );
        })
      ) : (
        <Text style={styles.empty}>Play a track to populate Up Next</Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8, paddingHorizontal: 4 },
  eyebrow: { fontSize: 10.5, fontWeight: "700", letterSpacing: 1.2, color: colors.tertiary },
  link: { flexDirection: "row", alignItems: "center", gap: 2 },
  linkText: { fontSize: 11.5, fontWeight: "600", color: colors.tertiary },
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 6, borderRadius: 10 },
  thumb: { borderRadius: 8 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 12.5, fontWeight: "500", color: colors.text },
  artist: { fontSize: 11, color: colors.tertiary, marginTop: 1 },
  play: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingLeft: 1 },
  empty: { fontSize: 12.5, color: colors.tertiary, textAlign: "center", paddingVertical: 28 },
});
