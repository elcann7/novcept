import { createElement, memo, useEffect, useMemo, useState, type CSSProperties } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { Image } from "expo-image";
import { mixSubtitle, mixTitle, type Mix } from "../services/mixes";
import { useT } from "../i18n";
import type { Track } from "../services/types";
import { Artwork } from "./components";
import { AppIcon } from "./icons";
import { Press } from "./Press";
import { colors, radius, space, whiteAlpha, type } from "./theme";
import { usePlayer } from "../store/player";
import { MIX_GRID, MIX_GRID_SMALL, coverSources, isVideoThumb } from "../cover/core";
import { Rings } from "../cover/Rings";
import { useCoverCells } from "../cover/useCover";
import { NovceptLogo } from "./desktop/NovceptBrand";

const MIX_PALETTES = [
  "76, 168, 118",
  "174, 96, 198",
  "214, 82, 74",
  "198, 146, 84",
  "196, 76, 134",
  "72, 136, 204",
];

function mixIndexOf(id: string): number {
  const num = parseInt(id.replace(/\D+/g, ""), 10);
  if (Number.isFinite(num) && num > 0) return num;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 6) + 1;
}

// spotify's "quick picks": two columns of compact tiles at the top of home
export const QuickTile = memo(function QuickTile({ track, onPress }: { track: Track; onPress: () => void }) {
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  const playing = usePlayer((state) => state.playing);
  return (
    <Press scale="row" haptic="select" onPress={onPress} baseColor={whiteAlpha(0.1)} hoverColor={whiteAlpha(0.16)} style={styles.quick}>
      <Artwork uri={track.artwork} size={56} style={{ borderRadius: 0 }} />
      <Text style={[styles.quickTitle, active && { color: colors.accent }]} numberOfLines={2}>
        {track.title}
      </Text>
      {active && playing ? <View style={styles.dot} /> : null}
    </Press>
  );
});

export function QuickGrid({ tracks, onPlay }: { tracks: Track[]; onPlay: (track: Track) => void }) {
  return (
    <View style={styles.grid}>
      {tracks.slice(0, 6).map((track) => (
        <View key={track.id} style={styles.cell}>
          <QuickTile track={track} onPress={() => onPlay(track)} />
        </View>
      ))}
    </View>
  );
}

// On PC/web: Novcept Editorial Duotone + Fine Micro-Grid cover with Aperture N badge & bold index.
// On native mobile: preserves existing Rings cover until iOS/Android pass.
export const MixCover = memo(function MixCover({ mix, size }: { mix: Mix; size: number }) {
  const sources = useMemo(() => {
    const raw = [...coverSources(mix.covers), ...mix.tracks.map((tr) => tr.artwork).filter(Boolean)];
    const seen = new Set<string>();
    return raw.filter((u) => {
      if (!u || seen.has(u)) return false;
      seen.add(u);
      return true;
    });
  }, [mix.covers, mix.tracks]);
  const small = size <= 72;
  const isWeb = Platform.OS === "web";
  const cells = useCoverCells(isWeb ? "" : small ? `${mix.id}.s` : mix.id, isWeb ? [] : sources, small ? MIX_GRID_SMALL : MIX_GRID);
  const [imgIdx, setImgIdx] = useState(0);
  useEffect(() => setImgIdx(0), [mix.id, sources.length]);
  const uri = sources[imgIdx];

  if (isWeb) {
    const idx = mixIndexOf(mix.id);
    const rgb = MIX_PALETTES[(idx - 1) % MIX_PALETTES.length]!;
    const numStr = String(idx).padStart(2, "0");
    return createElement(
      "div",
      {
        className: "nv-mix-card",
        style: {
          position: "relative",
          width: size,
          height: size,
          borderRadius: small ? 8 : 13,
          overflow: "hidden",
          background: "#141418",
          border: "1px solid rgba(255,255,255,0.09)",
          boxSizing: "border-box",
        } satisfies CSSProperties,
      },
      uri
        ? createElement(
            "div",
            {
              className: "nv-mix-zoom",
              style: {
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
              } satisfies CSSProperties,
            },
            createElement("img", {
              src: uri,
              alt: "",
              onError: () => setImgIdx((n) => n + 1),
              style: {
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                filter: "grayscale(100%) contrast(1.14) brightness(0.84)",
                transform: isVideoThumb(uri) ? "scale(1.34)" : undefined,
              } satisfies CSSProperties,
            }),
          )
        : createElement(
            "div",
            {
              style: {
                position: "absolute",
                inset: 0,
                display: "grid",
                placeItems: "center",
                background: "#1b1b22",
              } satisfies CSSProperties,
            },
            createElement(AppIcon, { name: "musical-notes", size: size * 0.3, color: colors.tertiary }),
          ),
      createElement("div", {
        style: {
          position: "absolute",
          inset: 0,
          background: `linear-gradient(155deg, rgba(${rgb}, 0.74) 0%, rgba(${rgb}, 0.24) 55%, rgba(8, 8, 11, 0.90) 100%)`,
          mixBlendMode: "multiply",
          pointerEvents: "none",
        } satisfies CSSProperties,
      }),
      createElement("div", {
        style: {
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at 22% 18%, rgba(${rgb}, 0.42), transparent 64%)`,
          mixBlendMode: "screen",
          opacity: 0.72,
          pointerEvents: "none",
        } satisfies CSSProperties,
      }),
      !small
        ? createElement("div", {
            style: {
              position: "absolute",
              inset: 0,
              backgroundImage: "radial-gradient(rgba(255,255,255,0.32) 0.9px, transparent 0.9px)",
              backgroundSize: "6px 6px",
              maskImage: "linear-gradient(135deg, rgba(0,0,0,0.55) 0%, transparent 62%)",
              WebkitMaskImage: "linear-gradient(135deg, rgba(0,0,0,0.55) 0%, transparent 62%)",
              pointerEvents: "none",
            } satisfies CSSProperties,
          })
        : null,
      !small
        ? createElement(
            "div",
            {
              style: {
                position: "absolute",
                top: 10,
                left: 10,
                width: 22,
                height: 22,
                borderRadius: 6,
                background: "rgba(9,9,11,0.58)",
                backdropFilter: "blur(8px)",
                display: "grid",
                placeItems: "center",
                pointerEvents: "none",
              } satisfies CSSProperties,
            },
            createElement(NovceptLogo, { size: 13, color: "#FFFFFF" }),
          )
        : null,
      !small
        ? createElement(
            "div",
            {
              style: {
                position: "absolute",
                left: 11,
                right: 11,
                bottom: 10,
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                pointerEvents: "none",
              } satisfies CSSProperties,
            },
            createElement(
              "span",
              {
                style: {
                  fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: Math.max(15, Math.round(size * 0.105)),
                  letterSpacing: "-0.03em",
                  color: "#fff",
                  textTransform: "uppercase",
                  lineHeight: 1,
                } satisfies CSSProperties,
              },
              "MIX",
            ),
            createElement(
              "span",
              {
                className: "nv-mix-num",
                style: {
                  fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
                  fontWeight: 800,
                  fontSize: Math.max(18, Math.round(size * 0.13)),
                  letterSpacing: "-0.04em",
                  color: "#ffffff",
                  lineHeight: 1,
                } satisfies CSSProperties,
              },
              numStr,
            ),
          )
        : null,
    );
  }

  // never a blank square: rings when computed, else the plain picture, else a note icon
  return (
    <View style={[styles.cover, { width: size, height: size }]}>
      {cells ? (
        <Rings cells={cells} id={mix.id} size={size} />
      ) : uri ? (
        <Image
          source={{ uri }}
          style={[StyleSheet.absoluteFill, isVideoThumb(uri) && { transform: [{ scale: 1.34 }] }]}
          contentFit="cover"
          onError={() => setImgIdx((n) => n + 1)}
        />
      ) : (
        <View style={styles.fallback}>
          <AppIcon name="musical-notes" size={size * 0.3} color={colors.tertiary} />
        </View>
      )}
    </View>
  );
});

export function MixTile({ mix, size = 160, onPress }: { mix: Mix; size?: number; onPress: () => void }) {
  const t = useT();
  return (
    <Press scale="tile" haptic="select" onPress={onPress} style={{ width: size }}>
      <MixCover mix={mix} size={size} />
      <Text style={styles.mixTitle} numberOfLines={1}>
        {mixTitle(mix, t)}
      </Text>
      <Text style={styles.mixSubtitle} numberOfLines={2}>
        {mixSubtitle(mix, t)}
      </Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space(3), gap: space(2), marginTop: space(4) },
  cell: { width: "48.6%" },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2.5),
    height: 56,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: whiteAlpha(0.1),
    paddingRight: space(2),
  },
  quickTitle: { ...type.bodyStrong, flex: 1, fontSize: 13, fontWeight: "700" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  fallback: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.elevated },
  cover: { borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.bg },
  mixTitle: { ...type.bodyStrong, marginTop: space(2) },
  mixSubtitle: { ...type.subhead, fontSize: 13, marginTop: 2, lineHeight: 17 },
});
