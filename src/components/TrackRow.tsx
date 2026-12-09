import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { CheckCircle2, Download, Heart, MoreHorizontal, Trash2 } from "lucide-react-native";
import { useAppStore, type ActionSheetItem } from "../store/useAppStore";
import { Artwork, PulsingEqBars, SpringPressable, usePalette } from "./NovceptKit";
import { formatTime } from "../theme/tokens";
import type { Track } from "../types/music";

export function useTrackActionSheet() {
  const playTrack = useAppStore((s) => s.playTrack);
  const playNext = useAppStore((s) => s.playNext);
  const addToQueue = useAppStore((s) => s.addToQueue);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const toggleTasteLike = useAppStore((s) => s.toggleTasteLike);
  const toggleDislike = useAppStore((s) => s.toggleDislike);
  const liked = useAppStore((s) => s.liked);
  const tasteLiked = useAppStore((s) => s.tasteLiked);
  const disliked = useAppStore((s) => s.disliked);
  const playlists = useAppStore((s) => s.playlists);
  const addTrackToPlaylist = useAppStore((s) => s.addTrackToPlaylist);
  const createPlaylist = useAppStore((s) => s.createPlaylist);
  const navigate = useAppStore((s) => s.navigate);
  const openActionSheet = useAppStore((s) => s.openActionSheet);
  const downloadTrack = useAppStore((s) => s.downloadTrack);
  const removeDownload = useAppStore((s) => s.removeDownload);
  const downloadedTracks = useAppStore((s) => s.downloadedTracks);
  const showToast = useAppStore((s) => s.showToast);

  return (track: Track, extraItems: ActionSheetItem[] = []) => {
    const isLiked = liked.some((t) => t.id === track.id);
    const isTasteLiked = tasteLiked.some((t) => t.id === track.id);
    const isDisliked = disliked.some((t) => t.id === track.id);
    const isDownloaded = downloadedTracks.some((d) => d.id === track.id);
    const items: ActionSheetItem[] = [
      { label: "Play now", onSelect: () => void playTrack(track) },
      { label: "Play next", onSelect: () => playNext(track) },
      { label: "Add to queue", onSelect: () => addToQueue(track) },
      {
        label: isLiked ? "Remove from Liked Songs" : "Save to Liked Songs",
        onSelect: () => toggleLike(track),
      },
      {
        label: isTasteLiked ? "Remove 'more like this'" : "More like this (Wave & Mixes)",
        onSelect: () => toggleTasteLike(track),
      },
      {
        label: isDisliked ? "Remove 'less like this'" : "Less like this (Wave & Mixes)",
        danger: !isDisliked,
        onSelect: () => toggleDislike(track),
      },
      isDownloaded
        ? { label: "Remove offline download", onSelect: () => void removeDownload(track.id) }
        : { label: "Download for offline", onSelect: () => void downloadTrack(track) },
      ...playlists.slice(0, 5).map((pl) => ({
        label: `Add to “${pl.name}”`,
        onSelect: () => {
          const ok = addTrackToPlaylist(pl.id, track);
          showToast(ok ? `Added to “${pl.name}”` : `Already in “${pl.name}”`);
        },
      })),
      {
        label: "Add to new playlist",
        onSelect: () => {
          const pl = createPlaylist();
          addTrackToPlaylist(pl.id, track);
        },
      },
    ];

    if (track.artistId || track.artist) {
      items.push({
        label: `Go to artist · ${track.artist}`,
        onSelect: () =>
          navigate({
            name: "artist",
            id: track.artistId || track.artist,
            artist: { id: track.artistId || track.artist, name: track.artist, artwork: track.artwork },
          }),
      });
    }
    if (track.albumId) {
      items.push({
        label: "Go to album",
        onSelect: () =>
          navigate({
            name: "album",
            id: track.albumId!,
            album: {
              id: track.albumId!,
              title: track.album || track.title,
              artist: track.artist,
              artistId: track.artistId,
              artwork: track.artwork,
            },
          }),
      });
    }
    items.push(...extraItems);
    openActionSheet({ title: track.title, subtitle: track.artist, artwork: track.artwork, items });
  };
}

export function TrackRow({
  track,
  index,
  onPlay,
  showIndex = false,
  onRemove,
  extraItems = [],
}: {
  track: Track;
  index: number;
  onPlay: () => void;
  showIndex?: boolean;
  onRemove?: () => void;
  extraItems?: ActionSheetItem[];
}) {
  const p = usePalette();
  const current = useAppStore((s) => s.queue[s.queueIndex]);
  const playing = useAppStore((s) => s.playing);
  const liked = useAppStore((s) => s.liked);
  const disliked = useAppStore((s) => s.disliked);
  const rowDensity = useAppStore((s) => s.rowDensity);
  const toggleLike = useAppStore((s) => s.toggleLike);
  const downloadTrack = useAppStore((s) => s.downloadTrack);
  const removeDownload = useAppStore((s) => s.removeDownload);
  const isDownloaded = useAppStore((s) => s.downloadedTracks.some((d) => d.id === track.id));
  const isDownloading = useAppStore((s) => s.downloadingIds.includes(track.id));
  const openMenu = useTrackActionSheet();

  const isCurrent = current?.id === track.id;
  const isLiked = liked.some((t) => t.id === track.id);
  const isDisliked = disliked.some((t) => t.id === track.id);
  const compact = rowDensity === "compact";

  return (
    <SpringPressable
      onPress={onPlay}
      onLongPress={() => openMenu(track, extraItems)}
      scaleTo={0.982}
      style={[
        styles.row,
        {
          paddingVertical: compact ? 6 : 9,
          backgroundColor: isCurrent ? "rgba(255,255,255,0.12)" : "transparent",
          opacity: isDisliked ? 0.55 : 1,
        },
      ]}
    >
      {showIndex ? (
        <View style={styles.idxWrap}>
          {isCurrent && playing ? (
            <PulsingEqBars color={p.accent} />
          ) : (
            <Text style={[styles.idxText, { color: isCurrent ? p.text : p.text3 }]}>{index + 1}</Text>
          )}
        </View>
      ) : null}

      <Artwork uri={track.artwork} size={compact ? 42 : 48} radius={8} iconSize={compact ? 15 : 18} />

      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, { color: isCurrent ? p.accent : p.text }]}>
          {track.title}
        </Text>
        <View style={styles.subRow}>
          {isDownloaded ? <CheckCircle2 size={11} color={p.text2} style={{ marginRight: 4 }} /> : null}
          <Text numberOfLines={1} style={[styles.artist, { color: p.text2 }]}>
            {track.artist}
            {track.durationS ? ` · ${formatTime(track.durationS)}` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <SpringPressable
          onPress={(e) => {
            e.stopPropagation();
            toggleLike(track);
          }}
          hitSlop={8}
          scaleTo={0.82}
          style={styles.iconBtn}
        >
          <Heart size={16} color={isLiked ? p.text : p.text3} fill={isLiked ? p.text : "none"} />
        </SpringPressable>

        {isDownloading ? (
          <View style={styles.iconBtn}>
            <ActivityIndicator size="small" color={p.text} />
          </View>
        ) : isDownloaded ? (
          <SpringPressable
            onPress={(e) => {
              e.stopPropagation();
              void removeDownload(track.id);
            }}
            hitSlop={8}
            scaleTo={0.85}
            style={styles.iconBtn}
          >
            <CheckCircle2 size={16} color={p.text} />
          </SpringPressable>
        ) : (
          <SpringPressable
            onPress={(e) => {
              e.stopPropagation();
              void downloadTrack(track);
            }}
            hitSlop={8}
            scaleTo={0.85}
            style={styles.iconBtn}
          >
            <Download size={15} color={p.text3} />
          </SpringPressable>
        )}

        {onRemove ? (
          <SpringPressable
            onPress={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            hitSlop={8}
            scaleTo={0.85}
            style={styles.iconBtn}
          >
            <Trash2 size={15} color={p.text3} />
          </SpringPressable>
        ) : (
          <SpringPressable
            onPress={(e) => {
              e.stopPropagation();
              openMenu(track, extraItems);
            }}
            hitSlop={8}
            scaleTo={0.85}
            style={styles.iconBtn}
          >
            <MoreHorizontal size={17} color={p.text3} />
          </SpringPressable>
        )}
      </View>
    </SpringPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 10,
    borderRadius: 11,
  },
  idxWrap: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  idxText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14.5,
    fontWeight: "600",
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  artist: {
    fontSize: 12.5,
    flex: 1,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  iconBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
