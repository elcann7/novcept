import React, { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowDownToLine, HardDriveDownload, Heart, LayoutGrid, Link2, List, Pin, Play, Plus, X } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, SectionHeader, SpringPressable, usePalette } from "../components/NovceptKit";
import { formatBytes } from "../theme/tokens";
import type { Playlist } from "../types/music";

export function LibraryScreen() {
  const p = usePalette();
  const liked = useAppStore((s) => s.liked);
  const playlists = useAppStore((s) => s.playlists);
  const mixes = useAppStore((s) => s.mixes);
  const cachedTracks = useAppStore((s) => s.cachedTracks);
  const cacheBytes = useAppStore((s) => s.cacheBytes);
  const downloadedTracks = useAppStore((s) => s.downloadedTracks);
  const downloadsBytes = useAppStore((s) => s.downloadsBytes);

  const navigate = useAppStore((s) => s.navigate);
  const setCreatePlaylistModalOpen = useAppStore((s) => s.setCreatePlaylistModalOpen);
  const togglePinPlaylist = useAppStore((s) => s.togglePinPlaylist);
  const deletePlaylist = useAppStore((s) => s.deletePlaylist);
  const playTracks = useAppStore((s) => s.playTracks);
  const openActionSheet = useAppStore((s) => s.openActionSheet);
  const importPlaylistFromUrl = useAppStore((s) => s.importPlaylistFromUrl);

  const [filter, setFilter] = useState<"all" | "playlists" | "mixes">("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [importOpen, setImportOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);

  const runImport = async () => {
    if (!importUrl.trim() || importing) return;
    setImporting(true);
    try {
      const res = await importPlaylistFromUrl(importUrl);
      if (res.ok) {
        setImportUrl("");
        setImportOpen(false);
      }
    } finally {
      setImporting(false);
    }
  };

  const openPlMenu = (pl: Playlist) => {
    openActionSheet({
      title: pl.name,
      subtitle: `${pl.tracks.length} songs`,
      artwork: pl.cover || pl.tracks[0]?.artwork,
      items: [
        { label: "Play playlist", onSelect: () => pl.tracks.length && void playTracks(pl.tracks, 0) },
        { label: "Open playlist", onSelect: () => navigate({ name: "playlist", id: pl.id }) },
        { label: pl.pinned ? "Unpin playlist" : "Pin playlist", onSelect: () => togglePinPlaylist(pl.id) },
        { label: "Delete playlist", danger: true, onSelect: () => deletePlaylist(pl.id) },
      ],
    });
  };

  const systemCards = [
    { icon: Heart, fill: true, title: "Liked Songs", sub: `${liked.length} saved songs`, to: { name: "liked" } as const },
    {
      icon: ArrowDownToLine,
      fill: false,
      title: "Downloads",
      sub: `${downloadedTracks.length} offline · ${formatBytes(downloadsBytes)}`,
      to: { name: "downloads" } as const,
    },
    {
      icon: HardDriveDownload,
      fill: false,
      title: "Cached Songs",
      sub: `${cachedTracks.length} cached · ${formatBytes(cacheBytes)}`,
      to: { name: "cached" } as const,
    },
  ];

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}
    >
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heading, { color: p.text }]}>Library</Text>
          <Text style={[styles.subline, { color: p.text3 }]}>
            {playlists.length} playlists · {liked.length} liked · {downloadedTracks.length} downloaded
          </Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <SpringPressable
            onPress={() => setImportOpen(true)}
            haptic
            scaleTo={0.94}
            style={[styles.newBtn, { backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: p.line }]}
          >
            <Link2 size={14} color={p.text} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: p.text }}>Import</Text>
          </SpringPressable>
          <SpringPressable
            onPress={() => setCreatePlaylistModalOpen(true)}
            haptic
            scaleTo={0.94}
            style={[styles.newBtn, { backgroundColor: p.accent }]}
          >
            <Plus size={15} color={p.ink} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: p.ink }}>New</Text>
          </SpringPressable>
        </View>
      </View>

      <Modal visible={importOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setImportOpen(false)}>
        <View style={{ flex: 1, backgroundColor: p.bg, padding: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <Text style={{ fontSize: 19, fontWeight: "800", color: p.text }}>Import Playlist</Text>
            <Pressable onPress={() => setImportOpen(false)} hitSlop={10}>
              <X size={20} color={p.text2} />
            </Pressable>
          </View>
          <Text style={{ fontSize: 13, color: p.text3, lineHeight: 19, marginBottom: 14 }}>
            Paste a public Spotify, YouTube, or novcept.com playlist link to copy its tracks into Novcept.
          </Text>
          <TextInput
            autoFocus
            autoCapitalize="none"
            autoCorrect={false}
            value={importUrl}
            onChangeText={setImportUrl}
            onSubmitEditing={() => void runImport()}
            placeholder="https://open.spotify.com/playlist/..."
            placeholderTextColor={p.text3}
            style={{
              height: 46,
              borderRadius: 11,
              borderWidth: 1,
              borderColor: p.lineStrong,
              backgroundColor: "rgba(255,255,255,0.04)",
              color: p.text,
              paddingHorizontal: 14,
              fontSize: 14,
            }}
          />
          <Pressable
            disabled={!importUrl.trim() || importing}
            onPress={() => void runImport()}
            style={{
              height: 46,
              borderRadius: 11,
              backgroundColor: p.accent,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 8,
              marginTop: 14,
              opacity: !importUrl.trim() || importing ? 0.5 : 1,
            }}
          >
            {importing ? <ActivityIndicator size="small" color={p.ink} /> : <Link2 size={15} color={p.ink} />}
            <Text style={{ fontSize: 14, fontWeight: "700", color: p.ink }}>
              {importing ? "Importing songs…" : "Import Playlist"}
            </Text>
          </Pressable>
        </View>
      </Modal>

      {/* Filter + View Mode */}
      <View style={styles.controlsRow}>
        <View style={[styles.segWrap, { borderColor: p.line }]}>
          {(["all", "playlists", "mixes"] as const).map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[styles.segBtn, filter === f && { backgroundColor: "rgba(255,255,255,0.13)" }]}
            >
              <Text style={[styles.segText, { color: filter === f ? p.text : p.text2 }]}>
                {f[0]!.toUpperCase() + f.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.segWrap, { borderColor: p.line }]}>
          <Pressable
            onPress={() => setView("grid")}
            style={[styles.iconSeg, view === "grid" && { backgroundColor: "rgba(255,255,255,0.13)" }]}
          >
            <LayoutGrid size={15} color={view === "grid" ? p.text : p.text3} />
          </Pressable>
          <Pressable
            onPress={() => setView("list")}
            style={[styles.iconSeg, view === "list" && { backgroundColor: "rgba(255,255,255,0.13)" }]}
          >
            <List size={15} color={view === "list" ? p.text : p.text3} />
          </Pressable>
        </View>
      </View>

      {/* System Cards */}
      {filter === "all" ? (
        <View style={{ gap: 10, marginBottom: 26 }}>
          {systemCards.map(({ icon: Icon, fill, title, sub, to }) => (
            <SpringPressable
              key={title}
              onPress={() => navigate(to)}
              scaleTo={0.975}
              haptic
              style={[
                styles.sysCard,
                { backgroundColor: "rgba(20, 20, 25, 0.56)", borderColor: "rgba(255,255,255,0.1)" },
              ]}
            >
              <View style={styles.sysIcon}>
                <Icon size={20} color={p.text} fill={fill ? p.text : "none"} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.sysTitle, { color: p.text }]}>{title}</Text>
                <Text style={[styles.sysSub, { color: p.text2 }]}>{sub}</Text>
              </View>
            </SpringPressable>
          ))}
        </View>
      ) : null}

      {/* Your Playlists */}
      {filter === "all" || filter === "playlists" ? (
        <View style={{ marginBottom: 28 }}>
          <SectionHeader title="Your Playlists" />
          {playlists.length === 0 ? (
            <View style={[styles.emptyBox, { borderColor: p.lineStrong }]}>
              <Text style={{ fontSize: 13.5, color: p.text2, marginBottom: 12 }}>No playlists yet.</Text>
              <Pressable
                onPress={() => setCreatePlaylistModalOpen(true)}
                style={[styles.newBtn, { backgroundColor: p.accent }]}
              >
                <Plus size={14} color={p.ink} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: p.ink }}>Create Playlist</Text>
              </Pressable>
            </View>
          ) : view === "grid" ? (
            <View style={styles.plGrid}>
              {playlists.map((pl) => (
                <SpringPressable
                  key={pl.id}
                  onPress={() => navigate({ name: "playlist", id: pl.id })}
                  onLongPress={() => openPlMenu(pl)}
                  scaleTo={0.965}
                  haptic
                  style={styles.plCard}
                >
                  <View style={[styles.plArtWrap, { borderColor: "rgba(255,255,255,0.12)" }]}>
                    <Artwork uri={pl.cover || pl.tracks[0]?.artwork} radius={13} style={StyleSheet.absoluteFill} iconSize={28} />
                    {pl.pinned ? (
                      <View style={styles.pinBadge}>
                        <Pin size={11} color="#fff" fill="#fff" />
                      </View>
                    ) : null}
                    {pl.tracks.length > 0 ? (
                      <SpringPressable
                        scaleTo={0.86}
                        haptic
                        onPress={(e) => {
                          e.stopPropagation();
                          void playTracks(pl.tracks, 0);
                        }}
                        style={[styles.plPlayBtn, { backgroundColor: p.accent }]}
                      >
                        <Play size={14} color={p.ink} fill={p.ink} style={{ marginLeft: 1.5 }} />
                      </SpringPressable>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={[styles.plName, { color: p.text }]}>
                    {pl.name}
                  </Text>
                  <Text style={[styles.plMeta, { color: p.text3 }]}>{pl.tracks.length} songs</Text>
                </SpringPressable>
              ))}
            </View>
          ) : (
            <View style={{ gap: 4 }}>
              {playlists.map((pl) => (
                <Pressable
                  key={pl.id}
                  onPress={() => navigate({ name: "playlist", id: pl.id })}
                  onLongPress={() => openPlMenu(pl)}
                  style={({ pressed }) => [styles.plRow, pressed && { backgroundColor: "rgba(255,255,255,0.06)" }]}
                >
                  <Artwork uri={pl.cover || pl.tracks[0]?.artwork} size={48} radius={9} iconSize={18} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.plName, { color: p.text, marginTop: 0 }]}>
                      {pl.name}
                    </Text>
                    <Text numberOfLines={1} style={[styles.plMeta, { color: p.text3 }]}>
                      Playlist · {pl.tracks.length} songs{pl.description ? ` · ${pl.description}` : ""}
                    </Text>
                  </View>
                  {pl.pinned ? <Pin size={13} color={p.text2} /> : null}
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {/* Made for you mixes */}
      {(filter === "all" || filter === "mixes") && mixes.length > 0 ? (
        <View>
          <SectionHeader title="Made for you" />
          <View style={styles.plGrid}>
            {mixes.map((mix) => (
              <SpringPressable
                key={mix.id}
                onPress={() => navigate({ name: "mix", id: mix.id })}
                scaleTo={0.96}
                haptic
                style={styles.plCard}
              >
                <View style={[styles.plArtWrap, { borderColor: "rgba(255,255,255,0.12)" }]}>
                  <Artwork uri={mix.tracks[0]?.artwork} radius={12} style={StyleSheet.absoluteFill} iconSize={26} />
                  <LinearGradient
                    colors={["rgba(0,0,0,0.08)", "rgba(9,9,11,0.5)", "rgba(9,9,11,0.88)"]}
                    style={StyleSheet.absoluteFill}
                  />
                  <Text style={styles.mixNum}>{mix.num}</Text>
                  <Text numberOfLines={1} style={styles.mixLabel}>
                    {mix.title}
                  </Text>
                </View>
                <Text numberOfLines={1} style={[styles.plMeta, { color: p.text2, marginTop: 6 }]}>
                  {mix.subtitle}
                </Text>
              </SpringPressable>
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 130,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  heading: {
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -0.9,
  },
  subline: {
    fontSize: 12.5,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  newBtn: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  segWrap: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
    gap: 2,
  },
  segBtn: {
    paddingHorizontal: 12,
    height: 29,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  segText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  iconSeg: {
    width: 32,
    height: 29,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  sysCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  sysIcon: {
    width: 46,
    height: 46,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.07)",
    alignItems: "center",
    justifyContent: "center",
  },
  sysTitle: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  sysSub: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyBox: {
    paddingVertical: 38,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
  },
  plGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 18,
  },
  plCard: {
    width: "48%",
  },
  plArtWrap: {
    aspectRatio: 1,
    borderRadius: 13,
    borderWidth: 1,
    overflow: "hidden",
    backgroundColor: "#131316",
  },
  pinBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: "rgba(0,0,0,0.62)",
    alignItems: "center",
    justifyContent: "center",
  },
  plPlayBtn: {
    position: "absolute",
    right: 9,
    bottom: 9,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  plName: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 7,
  },
  plMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  plRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 8,
    borderRadius: 10,
    marginHorizontal: -8,
  },
  mixNum: {
    position: "absolute",
    top: 10,
    left: 10,
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(255,255,255,0.75)",
    letterSpacing: 1,
  },
  mixLabel: {
    position: "absolute",
    left: 11,
    right: 11,
    bottom: 10,
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
