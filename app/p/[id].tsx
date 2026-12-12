import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ListPlus, Play, Share2, Shuffle } from "lucide-react-native";
import { useAppStore } from "../../src/store/useAppStore";
import { Artwork, ScreenBackHeader, usePalette } from "../../src/components/NovceptKit";
import { TrackRow } from "../../src/components/TrackRow";
import { PlaylistScreen } from "../../src/screens/CollectionScreens";
import { fetchPublicPlaylist, playlistCloudId } from "../../src/services/cloudSync";
import type { SharedPlaylistData } from "../../src/types/music";

export default function SharedPlaylistRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const p = usePalette();
  const rawId = Array.isArray(id) ? id[0] || "" : id || "";
  const cleanId = decodeURIComponent(rawId).toLowerCase();

  const owned = useAppStore((s) =>
    s.playlists.find((pl) => pl.id.toLowerCase() === cleanId || playlistCloudId(pl.id) === cleanId),
  );
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const saveSharedPlaylist = useAppStore((s) => s.saveSharedPlaylist);

  const [shared, setShared] = useState<SharedPlaylistData | null>(null);
  const [loading, setLoading] = useState(!owned);

  useEffect(() => {
    if (owned) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    void fetchPublicPlaylist(cleanId)
      .then((res) => {
        if (alive) setShared(res);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [cleanId, owned]);

  if (owned) {
    return <PlaylistScreen id={owned.id} />;
  }

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: p.bg }]}>
        <ScreenBackHeader title="Shared Playlist" />
        <View style={styles.centerInner}>
          <ActivityIndicator size="large" color={p.text2} />
          <Text style={{ color: p.text3, marginTop: 12, fontSize: 13.5 }}>Loading shared playlist…</Text>
        </View>
      </View>
    );
  }

  if (!shared) {
    return (
      <View style={[styles.center, { backgroundColor: p.bg }]}>
        <ScreenBackHeader title="Shared Playlist" />
        <View style={styles.centerInner}>
          <Text style={{ color: p.text, fontSize: 18, fontWeight: "700" }}>Playlist unavailable</Text>
          <Text style={{ color: p.text3, fontSize: 13.5, marginTop: 6, textAlign: "center" }}>
            This playlist is either private or no longer exists.
          </Text>
          <Pressable
            onPress={() => router.replace("/(tabs)/home" as never)}
            style={[styles.pillBtn, { backgroundColor: p.accent, marginTop: 18 }]}
          >
            <Text style={{ color: p.ink, fontWeight: "700", fontSize: 13.5 }}>Go Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const hasTracks = shared.tracks.length > 0;
  return (
    <View style={{ flex: 1, backgroundColor: p.bg }}>
      <ScreenBackHeader title={shared.name} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Artwork uri={shared.cover || shared.tracks[0]?.artwork} size={184} radius={16} iconSize={44} />
          <Text style={[styles.eyebrow, { color: p.text3 }]}>SHARED PLAYLIST</Text>
          <Text style={[styles.title, { color: p.text }]}>{shared.name}</Text>
          <Text style={[styles.meta, { color: p.text2 }]}>
            {shared.ownerName}
            {shared.ownerHandle ? ` (${shared.ownerHandle})` : ""} · {shared.tracks.length}{" "}
            {shared.tracks.length === 1 ? "song" : "songs"}
          </Text>
          {shared.description ? (
            <Text style={[styles.desc, { color: p.text3 }]}>{shared.description}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              disabled={!hasTracks}
              onPress={() => void playTracks(shared.tracks, 0)}
              style={[styles.playPill, { backgroundColor: p.accent, opacity: hasTracks ? 1 : 0.45 }]}
            >
              <Play size={16} color={p.ink} fill={p.ink} />
              <Text style={{ color: p.ink, fontSize: 14, fontWeight: "700" }}>Play</Text>
            </Pressable>
            <Pressable
              disabled={!hasTracks}
              onPress={() => {
                setShuffle(true);
                void playTracks(shared.tracks, Math.floor(Math.random() * shared.tracks.length));
              }}
              style={[styles.roundBtn, { borderColor: p.line, opacity: hasTracks ? 1 : 0.45 }]}
            >
              <Shuffle size={17} color={p.text} />
            </Pressable>
            <Pressable
              onPress={() => saveSharedPlaylist(shared)}
              style={[styles.savePill, { borderColor: p.lineStrong }]}
            >
              <ListPlus size={16} color={p.text} />
              <Text style={{ color: p.text, fontSize: 13.5, fontWeight: "700" }}>Save</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                void Share.share({
                  title: shared.name,
                  message: `${shared.name} — listen on Novcept\nhttps://novcept.com/p/${shared.id}`,
                  url: `https://novcept.com/p/${shared.id}`,
                })
              }
              style={[styles.roundBtn, { borderColor: p.line }]}
            >
              <Share2 size={17} color={p.text} />
            </Pressable>
          </View>
        </View>

        <View style={{ marginHorizontal: -10, marginTop: 12 }}>
          {shared.tracks.map((t, i) => (
            <TrackRow
              key={`${t.id}-${i}`}
              track={t}
              index={i}
              showIndex
              onPlay={() => void playTracks(shared.tracks, i)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1 },
  centerInner: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  container: { paddingHorizontal: 18, paddingBottom: 140 },
  hero: { alignItems: "center", paddingTop: 10, paddingBottom: 12 },
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1.1, marginTop: 16 },
  title: { fontSize: 24, fontWeight: "800", textAlign: "center", marginTop: 6 },
  meta: { fontSize: 13, marginTop: 5, textAlign: "center" },
  desc: { fontSize: 12.5, marginTop: 6, textAlign: "center", lineHeight: 18 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16 },
  playPill: {
    height: 42,
    paddingHorizontal: 22,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  savePill: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  roundBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  pillBtn: {
    height: 40,
    paddingHorizontal: 20,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
