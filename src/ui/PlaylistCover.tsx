import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { Playlist } from "../store/playlists";
import { playlistCovers } from "../store/playlists";
import { AppIcon } from "./icons";
import { radius } from "./theme";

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
        <LinearGradient colors={["#3F3F46", "#18181B"]} style={[StyleSheet.absoluteFill, styles.empty]}>
          <AppIcon name="musical-notes" size={size * 0.38} color="rgba(255,255,255,0.6)" />
        </LinearGradient>
      )}
    </View>
  );
}

// "liked songs": a gradient with a heart, like spotify's
export function LikedCover({ size }: { size: number }) {
  return (
    <LinearGradient
      colors={["#4F2FE0", "#8E7BFA", "#C4EFDC"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.empty, { width: size, height: size, borderRadius: size > 100 ? radius.md : radius.sm }]}
    >
      <AppIcon name="heart" size={size * 0.4} color="#fff" />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  root: { overflow: "hidden", backgroundColor: "#27272A" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  empty: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
