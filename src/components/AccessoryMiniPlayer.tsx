// Official iOS 26 NativeTabs.BottomAccessory Mini-Player.
// UIKit renders the native Apple Liquid Glass capsule around this view automatically,
// morphing seamlessly between `regular` (above the tab bar) and `inline` (minimized on scroll).
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { NativeTabs } from "expo-router/native-tabs";
import * as Haptics from "expo-haptics";
import { Pause, Play, SkipForward } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, NovceptLogo, usePalette } from "./NovceptKit";

export function AccessoryMiniPlayer() {
  const placement = NativeTabs.BottomAccessory.usePlacement();
  const p = usePalette();
  const track = useAppStore((s) => s.queue[s.queueIndex]);
  const playing = useAppStore((s) => s.playing);
  const loading = useAppStore((s) => s.loading);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const nextTrack = useAppStore((s) => s.nextTrack);
  const startWave = useAppStore((s) => s.startWave);
  const setFullscreen = useAppStore((s) => s.setFullscreen);

  const isInline = placement === "inline";

  const onBarPress = () => {
    void Haptics.selectionAsync().catch(() => {});
    if (track) setFullscreen(true);
    else void startWave();
  };

  if (isInline) {
    return (
      <Pressable onPress={onBarPress} style={styles.inlineRow}>
        {track ? (
          <Artwork uri={track.artwork} size={28} radius={7} iconSize={13} />
        ) : (
          <NovceptLogo size={22} color={p.text} />
        )}
        <Text numberOfLines={1} style={[styles.inlineTitle, { color: p.text }]}>
          {track ? track.title : "Your Wave"}
        </Text>
        <Pressable
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          style={styles.inlineBtn}
        >
          {loading ? (
            <ActivityIndicator size="small" color={p.text} />
          ) : playing ? (
            <Pause size={16} color={p.text} fill={p.text} />
          ) : (
            <Play size={16} color={p.text} fill={p.text} style={{ marginLeft: 1 }} />
          )}
        </Pressable>
      </Pressable>
    );
  }

  return (
    <Pressable onPress={onBarPress} style={styles.regularRow}>
      {track ? (
        <Artwork uri={track.artwork} size={36} radius={8} iconSize={16} />
      ) : (
        <View style={styles.idleBadge}>
          <NovceptLogo size={22} color={p.text} />
        </View>
      )}

      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.title, { color: p.text }]}>
          {track ? track.title : "Not Playing"}
        </Text>
        <Text numberOfLines={1} style={[styles.artist, { color: p.text2 }]}>
          {track ? track.artist : "Tap to start Your Wave"}
        </Text>
      </View>

      <Pressable
        hitSlop={10}
        onPress={(e) => {
          e.stopPropagation();
          togglePlay();
        }}
        style={styles.iconBtn}
      >
        {loading ? (
          <ActivityIndicator size="small" color={p.text} />
        ) : playing ? (
          <Pause size={19} color={p.text} fill={p.text} />
        ) : (
          <Play size={19} color={p.text} fill={p.text} style={{ marginLeft: 1.5 }} />
        )}
      </Pressable>

      {track ? (
        <Pressable
          hitSlop={10}
          onPress={(e) => {
            e.stopPropagation();
            void nextTrack();
          }}
          style={styles.iconBtn}
        >
          <SkipForward size={19} color={p.text} fill={p.text} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  regularRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 10,
  },
  idleBadge: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  artist: {
    fontSize: 12,
    marginTop: 1,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  inlineTitle: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  inlineBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
});
