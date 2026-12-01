import { memo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Text } from "./Text";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { AppIcon, type IconName } from "./icons";
import { colors, panel, radius, space, type, fontSize } from "./theme";
import { useDesktop } from "./desktop/desktop";
import type { CollectionCard, Track } from "../services/types";
import { artistLine } from "../services/types";
import { formatTime } from "./theme";
import { useLibrary } from "../store/library";
import { usePlayer } from "../store/player";
import { NowPlayingBars } from "./NowPlayingBars";

export type { IconName };

export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <AppIcon name={name} size={size} color={color} />;
}

export function IconButton({
  name,
  size = 22,
  color = colors.text,
  onPress,
  disabled,
  style,
  label,
}: {
  name: IconName;
  size?: number;
  color?: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.iconButton,
        { opacity: disabled ? 0.3 : pressed ? 0.55 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] },
        style,
      ]}
    >
      <AppIcon name={name} size={size} color={color} />
    </Pressable>
  );
}

export function Artwork({
  uri,
  size,
  round,
  style,
}: {
  uri?: string;
  size: number;
  round?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  // older caches kept 16:9 hq720 links, which some uploads don't have
  const source = uri?.replace("/hq720.jpg", "/hqdefault.jpg");
  // 4:3 video thumbnails carry black bars above and below a 16:9 frame
  const letterboxed = Boolean(source && /ytimg\.com\/vi\/[^/]+\/(hq|sd|mq)?default\.jpg/.test(source));
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: round ? size / 2 : size > 100 ? radius.md : radius.sm },
        styles.artwork,
        style,
      ]}
    >
      {source ? (
        <Image
          source={{ uri: source }}
          style={[StyleSheet.absoluteFill, letterboxed && { transform: [{ scale: 1.34 }] }]}
          contentFit="cover"
          transition={180}
          recyclingKey={source}
        />
      ) : (
        <AppIcon name="musical-notes" size={size * 0.35} color={colors.tertiary} />
      )}
    </View>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={type.title} numberOfLines={1}>
        {title}
      </Text>
      {action}
    </View>
  );
}

export function DownloadBadge({ id }: { id: string }) {
  const saved = useLibrary((state) => Boolean(state.downloads[id]));
  const busy = useLibrary((state) => Boolean(state.downloading[id]));
  if (busy) return <ActivityIndicator size="small" color={colors.secondary} style={{ marginRight: 2 }} />;
  if (!saved) return null;
  return <AppIcon name="arrow-down-circle" size={15} color={colors.secondary} />;
}

export const TrackRow = memo(function TrackRow({
  track,
  index,
  onPress,
  onMore,
  showArtwork = true,
}: {
  track: Track;
  index?: number;
  onPress: () => void;
  onMore?: () => void;
  showArtwork?: boolean;
}) {
  const playingId = usePlayer((state) => state.queue[state.index]?.id);
  const active = playingId === track.id;
  const playing = usePlayer((state) => state.playing);
  const desktop = useDesktop();
  const [hover, setHover] = useState(false);
  // pc: a table row (# / title / album / duration), hover highlights it
  if (desktop)
    return (
      <Pressable
        onPress={onPress}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={[styles.drow, hover && { backgroundColor: panel.hover }]}
      >
        {index !== undefined ? (
          <View style={{ width: 40, alignItems: "center" }}>
            {hover ? (
              <AppIcon name="play" size={14} color={colors.text} />
            ) : active ? (
              <NowPlayingBars playing={playing} />
            ) : (
              <Text style={[styles.rowIndex, { width: 40 }]}>{index + 1}</Text>
            )}
          </View>
        ) : null}
        <View style={[styles.dtitle, index === undefined && { paddingLeft: 4 }]}>
          {showArtwork ? <Artwork uri={track.artwork} size={40} /> : null}
          <View style={styles.rowText}>
            <View style={styles.titleLine}>
              {active && index === undefined ? <NowPlayingBars playing={playing} /> : null}
              <Text style={[styles.dname, { flexShrink: 1 }]} numberOfLines={1}>
                {track.title}
              </Text>
            </View>
            <View style={styles.rowMeta}>
              <DownloadBadge id={track.id} />
              {track.explicit ? <Text style={styles.explicit}>E</Text> : null}
              <Text style={[type.subhead, hover && { color: colors.text }]} numberOfLines={1}>
                {artistLine(track.artists)}
              </Text>
            </View>
          </View>
        </View>
        <Text style={[type.subhead, styles.dalbum]} numberOfLines={1}>
          {track.album?.name ?? artistLine(track.artists)}
        </Text>
        <Text style={[type.subhead, styles.dtime]}>{track.durationMs ? formatTime(track.durationMs / 1000) : ""}</Text>
        <View style={{ width: 36, alignItems: "center" }}>
          {onMore ? (
            <View style={{ opacity: hover ? 1 : 0 }}>
              <IconButton name="ellipsis-horizontal" size={18} color={colors.secondary} onPress={onMore} label="More" />
            </View>
          ) : null}
        </View>
      </Pressable>
    );
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.elevated }]}
    >
      {showArtwork ? (
        <Artwork uri={track.artwork} size={48} />
      ) : (
        <View style={{ width: 24, alignItems: "center" }}>
          {active ? <NowPlayingBars playing={playing} /> : <Text style={styles.rowIndex}>{(index ?? 0) + 1}</Text>}
        </View>
      )}
      <View style={styles.rowText}>
        <View style={styles.titleLine}>
          {active && showArtwork ? <NowPlayingBars playing={playing} /> : null}
          <Text style={[type.body, styles.rowTitle, { flexShrink: 1 }]} numberOfLines={1}>
            {track.title}
          </Text>
        </View>
        <View style={styles.rowMeta}>
          <DownloadBadge id={track.id} />
          {track.explicit ? <Text style={styles.explicit}>E</Text> : null}
          <Text style={type.subhead} numberOfLines={1}>
            {artistLine(track.artists)}
            {track.durationMs ? ` · ${formatTime(track.durationMs / 1000)}` : ""}
          </Text>
        </View>
      </View>
      {onMore ? (
        <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={onMore} label="More" />
      ) : null}
    </Pressable>
  );
});

export const CollectionTile = memo(function CollectionTile({
  card,
  width = 150,
  onPress,
}: {
  card: CollectionCard;
  width?: number;
  onPress: () => void;
}) {
  const round = card.kind === "artist";
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width, opacity: pressed ? 0.7 : 1 }]}>
      <Artwork uri={card.artwork} size={width} round={round} />
      <Text style={[type.body, styles.tileTitle, round && { textAlign: "center" }]} numberOfLines={1}>
        {card.title}
      </Text>
      {card.subtitle ? (
        <Text style={[type.subhead, round && { textAlign: "center" }]} numberOfLines={1}>
          {card.subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
});

export const TrackTile = memo(function TrackTile({
  track,
  width = 150,
  onPress,
}: {
  track: Track;
  width?: number;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width, opacity: pressed ? 0.7 : 1 }]}>
      <Artwork uri={track.artwork} size={width} />
      <Text style={[type.body, styles.tileTitle]} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={type.subhead} numberOfLines={1}>
        {artistLine(track.artists)}
      </Text>
    </Pressable>
  );
});

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active && { backgroundColor: colors.text },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.chipText, active && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body?: string }) {
  return (
    <View style={styles.empty}>
      <AppIcon name={icon} size={40} color={colors.tertiary} />
      <Text style={[type.headline, { marginTop: space(3) }]}>{title}</Text>
      {body ? <Text style={[type.subhead, { textAlign: "center", marginTop: space(1) }]}>{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  iconButton: { alignItems: "center", justifyContent: "center", padding: 6 },
  artwork: {
    overflow: "hidden",
    backgroundColor: colors.elevated,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space(4),
    marginTop: space(7),
    marginBottom: space(3),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    gap: space(3),
  },
  drow: { flexDirection: "row", alignItems: "center", height: 56, marginHorizontal: 16, paddingHorizontal: 8, borderRadius: 6 },
  dtitle: { flex: 3, flexDirection: "row", alignItems: "center", gap: 12, minWidth: 0 },
  dname: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  dalbum: { flex: 2, paddingRight: 12 },
  dtime: { width: 70, textAlign: "right", paddingRight: 8, fontVariant: ["tabular-nums"] },
  rowIndex: { width: 24, textAlign: "center", color: colors.secondary, fontSize: fontSize.body, fontVariant: ["tabular-nums"] },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontWeight: "500" },
  titleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  explicit: {
    fontSize: fontSize.nano,
    fontWeight: "700",
    color: colors.bg,
    backgroundColor: colors.secondary,
    borderRadius: 3,
    paddingHorizontal: 4,
    overflow: "hidden",
  },
  tileTitle: { fontWeight: "600", marginTop: space(2) },
  chip: {
    paddingHorizontal: space(4),
    paddingVertical: space(2),
    borderRadius: radius.pill,
    backgroundColor: colors.elevated,
  },
  chipText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: space(16), paddingHorizontal: space(8) },
});
