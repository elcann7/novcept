import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import type { Playlist } from "../store/playlists";
import { playlistCovers } from "../store/playlists";
import { AppIcon } from "./icons";
import { radius, whiteAlpha, colors, coverTints } from "./theme";

const isVideoThumb = (uri: string) => /ytimg\.com/.test(uri);

// spotify-style cover: the first four different artworks as a 2x2 collage
export function PlaylistCover({ playlist, size }: { playlist: Playlist; size: number }) {
  const covers = playlistCovers(playlist);
  const cell = covers.length >= 4 ? size / 2 : size;
  const shown = covers.length >= 4 ? covers : covers.slice(0, 1);
  return (
    <View style={[styles.root, { width: size, height: size, borderRadius: size > 100 ? radius.md : radius.sm }]}>
      {shown.length ? (
        <View style={styles.grid}>
          {shown.map((uri, i) => (
            <View key={`${uri}-${i}`} style={{ width: cell, height: cell, overflow: "hidden" }}>
              <Image
                source={{ uri }}
                style={[StyleSheet.absoluteFill, isVideoThumb(uri) && { transform: [{ scale: 1.34 }] }]}
                contentFit="cover"
              />
            </View>
          ))}
        </View>
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.empty, { backgroundColor: coverTints.empty }]}>
          <AppIcon name="musical-notes" size={size * 0.38} color={whiteAlpha(0.6)} />
        </View>
      )}
    </View>
  );
}

// "liked songs": a flat tint with a heart
export function LikedCover({ size }: { size: number }) {
  return (
    <View style={[styles.empty, { width: size, height: size, borderRadius: size > 100 ? radius.md : radius.sm, backgroundColor: coverTints.liked }]}>
      <AppIcon name="heart" size={size * 0.4} color={colors.white} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden", backgroundColor: colors.elevated },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  empty: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
