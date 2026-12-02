import { memo, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated from "react-native-reanimated";
import type { IconWeight } from "phosphor-react-native";
import { Text } from "./Text";
import { Press, haptic } from "./Press";
import { enterItem, fadeIn } from "./motion";
import { TextLink, PlayPauseIcon } from "./feedback";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { AppIcon, type IconName } from "./icons";
import { colors, panel, radius, space, type, fontSize, whiteAlpha, blackAlpha } from "./theme";
import { useDesktop } from "./desktop/desktop";
import type { CollectionCard, Track } from "../services/types";
import { artistLine } from "../services/types";
import { formatTime } from "./theme";
import { useLibrary } from "../store/library";
import { usePlayer } from "../store/player";
import { NowPlayingBars } from "./NowPlayingBars";
import { useT } from "../i18n";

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
  weight,
  haptic: hapticKind,
}: {
  name: IconName;
  size?: number;
  color?: string;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
  weight?: IconWeight;
  haptic?: "select" | "light" | "medium" | "success";
}) {
  // a 40px target: a round tint behind the glyph on hover, a secondary glyph turns white
  const box = Math.max(40, size + 16);
  return (
    <Press
      scale="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      disabled={disabled}
      haptic={hapticKind}
      hoverColor={whiteAlpha(0.08)}
      style={[styles.iconButton, { width: box, height: box, borderRadius: box / 2 }, style]}
    >
      {({ hovered }) => (
        <AppIcon name={name} size={size} color={hovered && color === colors.secondary ? colors.text : color} weight={weight} />
      )}
    </Press>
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
        { width: size, height: size, borderRadius: round ? size / 2 : size > 100 ? radius.lg : radius.md },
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

export function SectionHeader({ title, action, onAction }: { title: string; action?: ReactNode | string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[type.title, { flexShrink: 1 }]} numberOfLines={1}>
        {title}
      </Text>
      {typeof action === "string" ? <TextLink label={action} onPress={onAction ?? (() => undefined)} /> : action}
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
  enter,
}: {
  track: Track;
  index?: number;
  onPress: () => void;
  onMore?: () => void;
  showArtwork?: boolean;
  /** position among the first rows of a list: plays the entrance rise once, on mount */
  enter?: number;
}) {
  const t = useT();
  const playingId = usePlayer((state) => state.queue[state.index]?.id);
  const active = playingId === track.id;
  const playing = usePlayer((state) => state.playing);
  const desktop = useDesktop();
  const entering = enter !== undefined && enter < 8 ? enterItem(enter) : undefined;
  // pc: a table row (# / title / album / duration), hover tints it and swaps the number for a play glyph
  if (desktop)
    return (
      <Animated.View entering={entering}>
        <Press scale="row" onPress={onPress} hoverColor={whiteAlpha(0.06)} style={styles.drow}>
          {({ hovered: hover }) => (
            <>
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
              <View style={{ width: 40, alignItems: "center" }}>
                {onMore ? (
                  <View style={{ opacity: hover ? 1 : 0 }}>
                    <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={onMore} label={t("common.more")} />
                  </View>
                ) : null}
              </View>
            </>
          )}
        </Press>
      </Animated.View>
    );
  return (
    <Animated.View entering={entering}>
      <Press
        scale="row"
        onPress={onPress}
        onLongPress={
          onMore
            ? () => {
                haptic("medium");
                onMore();
              }
            : undefined
        }
        hoverColor={whiteAlpha(0.06)}
        style={styles.row}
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
          <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={onMore} label={t("common.more")} style={{ marginRight: -space(2) }} />
        ) : null}
      </Press>
    </Animated.View>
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
    <Press scale="tile" haptic="select" onPress={onPress} style={{ width }}>
      <Artwork uri={card.artwork} size={width} round={round} />
      <Text style={[type.body, styles.tileTitle, round && { textAlign: "center" }]} numberOfLines={1}>
        {card.title}
      </Text>
      {card.subtitle ? (
        <Text style={[type.subhead, round && { textAlign: "center" }]} numberOfLines={1}>
          {card.subtitle}
        </Text>
      ) : null}
    </Press>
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
    <Press scale="tile" haptic="select" onPress={onPress} style={{ width }}>
      <Artwork uri={track.artwork} size={width} />
      <Text style={[type.body, styles.tileTitle]} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={type.subhead} numberOfLines={1}>
        {artistLine(track.artists)}
      </Text>
    </Press>
  );
});

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Press
      scale="button"
      haptic="select"
      onPress={onPress}
      baseColor={active ? colors.text : colors.surface}
      hoverColor={active ? colors.text : colors.elevated}
      style={[styles.chip, { backgroundColor: active ? colors.text : colors.surface }, active && { borderColor: colors.text }]}
    >
      <Text style={[styles.chipText, active && { color: colors.bg }]}>{label}</Text>
    </Press>
  );
}

/** the round back button floating over a page header (art or gradient behind it) */
export function BackButton({ top }: { top: number }) {
  const t = useT();
  return (
    <View style={[styles.back, { top }]}>
      <Press
        scale="button"
        haptic="select"
        hitSlop={4}
        accessibilityLabel={t("common.back")}
        onPress={() => router.back()}
        baseColor={blackAlpha(0.35)}
        hoverColor={blackAlpha(0.5)}
        style={styles.backButton}
      >
        <AppIcon name="chevron-back" size={22} color={colors.text} />
      </Press>
    </View>
  );
}

/** the big white round play button of a page */
export function PlayFab({ onPress, playing, size = 56, label }: { onPress: () => void; playing?: boolean; size?: number; label?: string }) {
  const t = useT();
  return (
    <Press
      scale="button"
      haptic="light"
      onPress={onPress}
      accessibilityLabel={label ?? t("common.play")}
      baseColor={colors.accent}
      hoverColor="#E6E6E6"
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
    >
      <PlayPauseIcon playing={Boolean(playing)} size={26} color={colors.onAccent} />
    </Press>
  );
}

/** "Çal" / "Qarışdır": a pill with a glyph and a label, white when primary */
export function PillButton({
  label,
  icon,
  primary,
  onPress,
  style,
}: {
  label: string;
  icon: IconName;
  primary?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Press
      scale="button"
      haptic="light"
      onPress={onPress}
      baseColor={primary ? colors.accent : whiteAlpha(0.14)}
      hoverColor={primary ? "#E6E6E6" : whiteAlpha(0.2)}
      style={[styles.pill, style]}
    >
      <AppIcon name={icon} size={18} color={primary ? colors.onAccent : colors.text} />
      <Text style={[type.bodyStrong, { fontWeight: "700", color: primary ? colors.onAccent : colors.text }]}>{label}</Text>
    </Press>
  );
}

/** a 44px round secondary button (download, share) */
export function RoundButton({ children, onPress, disabled, label }: { children: ReactNode; onPress: () => void; disabled?: boolean; label?: string }) {
  return (
    <Press
      scale="button"
      haptic="select"
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      baseColor={whiteAlpha(0.14)}
      hoverColor={whiteAlpha(0.2)}
      style={styles.round}
    >
      {children}
    </Press>
  );
}

/** page headers: names in the display face, shrunk to the large title when long (2 lines at most) */
export const heroTitleStyle = (name: string) => (name.length > 22 ? type.largeTitle : type.display);

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body?: string }) {
  return (
    <Animated.View entering={fadeIn} style={styles.empty}>
      <AppIcon name={icon} size={40} color={colors.tertiary} />
      <Text style={[type.headline, { marginTop: space(3) }]}>{title}</Text>
      {body ? <Text style={[type.subhead, { textAlign: "center", marginTop: space(1) }]}>{body}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  iconButton: { alignItems: "center", justifyContent: "center" },
  artwork: {
    overflow: "hidden",
    backgroundColor: colors.elevated,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: space(3),
    paddingHorizontal: space(4),
    marginTop: space(8),
    marginBottom: space(3),
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: space(2),
    paddingHorizontal: space(2),
    paddingVertical: space(2),
    gap: space(3),
    borderRadius: radius.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: whiteAlpha(0.06),
  },
  drow: { flexDirection: "row", alignItems: "center", height: 56, marginHorizontal: 16, paddingHorizontal: 8, borderRadius: radius.md },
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
    height: 34,
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  chipText: { ...type.subhead, color: colors.text, fontWeight: "600" },
  empty: { alignItems: "center", paddingVertical: space(16), paddingHorizontal: space(8) },
  back: { position: "absolute", left: space(2) },
  backButton: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(1.5), height: 44, paddingHorizontal: space(5), borderRadius: radius.pill },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
