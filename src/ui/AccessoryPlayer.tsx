import { Pressable, StyleSheet, useColorScheme, View } from "react-native";
import { Text } from "./Text";
import { router } from "expo-router";
import { NativeTabs } from "expo-router/native-tabs";
import { Artwork, IconButton } from "./components";
import { useSquareArt } from "../services/squareArt";
import { space, whiteAlpha, blackAlpha, fontSize, colors } from "./theme";
import { artistLine } from "../services/types";
import { usePlayer } from "../store/player";

// the now-playing bar in ios 26's tab bar accessory, laid out like apple music's:
// the system draws the glass, we draw only artwork, title and two controls.
// "inline" is the small pill next to the collapsed tab bar.
export function AccessoryPlayer() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  const dark = useColorScheme() !== "light";
  const track = usePlayer((state) => state.queue[state.index]);
  const playing = usePlayer((state) => state.playing);
  const loading = usePlayer((state) => state.loading);
  const cover = useSquareArt(track);
  if (!track) return null;

  const ink = dark ? colors.white : colors.black;
  const inline = placement === "inline";

  return (
    <Pressable onPress={() => router.push("/player")} style={[styles.root, inline && styles.inline]}>
      <Artwork uri={cover} size={inline ? 26 : 34} round={inline} />
      <View style={styles.text}>
        <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
          {track.title}
        </Text>
        {inline ? null : (
          <Text style={[styles.artist, { color: dark ? whiteAlpha(0.6) : blackAlpha(0.5) }]} numberOfLines={1}>
            {artistLine(track.artists)}
          </Text>
        )}
      </View>
      <IconButton
        name={playing || loading ? "pause" : "play"}
        size={inline ? 18 : 21}
        color={ink}
        onPress={() => usePlayer.getState().toggle()}
        label={playing ? "Pause" : "Play"}
        style={styles.button}
      />
      {inline ? null : (
        <IconButton name="play-forward" size={21} color={ink} onPress={() => void usePlayer.getState().next()} label="Next" style={styles.button} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", alignItems: "center", gap: space(3), paddingLeft: space(2.5), paddingRight: space(2) },
  inline: { gap: space(2), paddingLeft: space(1.5), paddingRight: space(1) },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: fontSize.subhead, fontWeight: "600", letterSpacing: -0.2 },
  artist: { fontSize: fontSize.caption, marginTop: 1 },
  button: { width: 34, height: 34 },
});
