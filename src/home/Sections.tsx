import { memo } from "react";
import { FlatList, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "../ui/Text";
import { router } from "expo-router";
import { mixSubtitle, mixTitle, type Mix } from "../services/mixes";
import { useT } from "../i18n";
import { artistLine, type CollectionCard, type Track } from "../services/types";
import { PlaylistCover } from "../ui/PlaylistCover";
import type { Playlist } from "../store/playlists";
import { LinearGradient } from "expo-linear-gradient";
import { Artwork, CollectionTile, IconButton } from "../ui/components";
import { Press } from "../ui/Press";
import { enterItem } from "../ui/motion";
import { SquareArtwork } from "../ui/SquareArtwork";
import { Skeleton } from "../ui/Skeleton";
import { openTrackMenu } from "../ui/TrackMenu";
import { openCollection } from "../ui/Shelves";
import { MOODS } from "../ui/categories";
import { usePlayer } from "../store/player";
import { colors, space, type, whiteAlpha } from "../ui/theme";

// every shelf in this file uses the PC heading
const SectionHeader = ShelfHeader;

const CARD = 152;
const MIX_CARD = 160;

/** PC section heading: bold 19px title with a quiet subtitle and an optional action link */
export function ShelfHeader({ title, subtitle, action, onAction }: { title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.shelfHead}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.shelfTitle} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.shelfSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {action ? (
        <Press scale="button" haptic="select" hitSlop={8} onPress={onAction ?? (() => undefined)}>
          <Text style={styles.shelfAction}>{action}</Text>
        </Press>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- mixes --

/** PC MixCard: squircle cover, dark bottom gradient, "Mix N" + title on the cover, title and subtitle below */
export const MixCard = memo(function MixCard({ mix, index, size = MIX_CARD, onPress }: { mix: Mix; index: number; size?: number; onPress: () => void }) {
  const t = useT();
  const uri = mix.covers[0] || mix.tracks[0]?.artwork;
  return (
    <Press scale="tile" haptic="select" onPress={onPress} style={{ width: size }}>
      <View style={[styles.cover, { width: size, height: size }]}>
        <Artwork uri={uri} size={size} style={{ borderRadius: 0 }} />
        <LinearGradient colors={["rgba(0,0,0,0)", "rgba(9,9,11,0.82)"]} locations={[0.5, 1]} pointerEvents="none" style={StyleSheet.absoluteFill} />
        <View style={styles.mixOverlay} pointerEvents="none">
          <Text style={styles.mixEyebrow}>Mix {index}</Text>
          <Text style={styles.mixName} numberOfLines={1}>
            {mixTitle(mix, t)}
          </Text>
        </View>
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {mixTitle(mix, t)}
      </Text>
      <Text style={styles.cardSub} numberOfLines={1}>
        {mixSubtitle(mix, t)}
      </Text>
    </Press>
  );
});

export function MixShelf({ title, subtitle, mixes }: { title: string; subtitle?: string; mixes: Mix[] }) {
  return (
    <Animated.View entering={enterItem(1)}>
      <ShelfHeader title={title} subtitle={subtitle} />
      <FlatList
        horizontal
        data={mixes}
        keyExtractor={(mix) => mix.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item, index }) => <MixCard mix={item} index={index + 1} onPress={() => router.push(`/mix/${item.id}`)} />}
      />
    </Animated.View>
  );
}

// -------------------------------------------------------- track shelves --

const TrackCard = memo(function TrackCard({ track, onPress }: { track: Track; onPress: () => void }) {
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  return (
    <Press scale="tile" haptic="select" onPress={onPress} style={{ width: CARD }}>
      <SquareArtwork track={track} size={CARD} style={[styles.cover, active && { borderColor: colors.text }]} />
      <Text style={styles.cardTitle} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={styles.cardSub} numberOfLines={1}>
        {artistLine(track.artists)}
      </Text>
    </Press>
  );
});

export function TrackShelf({
  title,
  subtitle,
  tracks,
  onPlay,
  action,
  onAction,
}: {
  title: string;
  subtitle?: string;
  tracks: Track[];
  onPlay: (track: Track) => void;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <Animated.View entering={enterItem(1)}>
      <ShelfHeader title={title} subtitle={subtitle} action={action} onAction={onAction} />
      <FlatList
        horizontal
        data={tracks}
        keyExtractor={(track) => track.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        initialNumToRender={4}
        renderItem={({ item }) => <TrackCard track={item} onPress={() => onPlay(item)} />}
      />
    </Animated.View>
  );
}

export function CollectionShelf({ title, cards }: { title: string; cards: CollectionCard[] }) {
  return (
    <Animated.View entering={enterItem(1)}>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={cards}
        keyExtractor={(card) => card.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        initialNumToRender={4}
        renderItem={({ item }) => <CollectionTile card={item} width={CARD} onPress={() => openCollection(item)} />}
      />
    </Animated.View>
  );
}

/** the user's own playlists, with their collage covers */
export function PlaylistShelf({ title, playlists }: { title: string; playlists: Playlist[] }) {
  const t = useT();
  return (
    <Animated.View entering={enterItem(1)}>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={playlists}
        keyExtractor={(pl) => pl.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => (
          <Press scale="tile" haptic="select" onPress={() => router.push(`/playlist/${item.id}`)} style={{ width: CARD }}>
            <View style={styles.cover}>
              <PlaylistCover playlist={item} size={CARD} />
            </View>
            <Text style={[type.body, styles.cardTitle]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={type.subhead} numberOfLines={1}>
              {t("common.songs", { count: item.tracks.length })}
            </Text>
          </Press>
        )}
      />
    </Animated.View>
  );
}

export function ShelfSkeleton({ title }: { title: string }) {
  return (
    <View>
      <SectionHeader title={title} />
      <View style={styles.row}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: CARD }}>
            <Skeleton width={CARD} height={CARD} radiusValue={12} />
            <Skeleton width={CARD * 0.8} height={12} style={{ marginTop: space(2.5) }} />
            <Skeleton width={CARD * 0.5} height={12} style={{ marginTop: space(1.5) }} />
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------- quick picks --

const PICK_ROWS = 4;
const PICK_GAP = space(3);

const PickRow = memo(function PickRow({ track, onPress }: { track: Track; onPress: () => void }) {
  const t = useT();
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  return (
    <Press scale="row" onPress={onPress} hoverColor={whiteAlpha(0.06)} style={styles.pickRow}>
      <SquareArtwork track={track} size={48} style={styles.thumb} />
      <View style={styles.pickText}>
        <Text style={[type.body, { fontWeight: "600" }, active && { color: colors.accent }]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {artistLine(track.artists)}
        </Text>
      </View>
      <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={() => openTrackMenu(track)} label={t("common.more")} style={{ marginRight: -space(2) }} />
    </Press>
  );
});

// youtube music's "quick picks": pages of four songs, swiped sideways
export function QuickPicks({ title, tracks, onPlay }: { title: string; tracks: Track[]; onPlay: (track: Track) => void }) {
  const { width } = useWindowDimensions();
  const columnWidth = width - space(4) * 2 - space(6);
  const columns: Track[][] = [];
  for (let i = 0; i + PICK_ROWS <= tracks.length; i += PICK_ROWS) columns.push(tracks.slice(i, i + PICK_ROWS));
  if (!columns.length) return null;
  return (
    <Animated.View entering={enterItem(1)}>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={columns}
        keyExtractor={(column) => column[0]!.id}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={columnWidth + PICK_GAP}
        snapToAlignment="start"
        contentContainerStyle={{ paddingHorizontal: space(4), gap: PICK_GAP }}
        initialNumToRender={2}
        renderItem={({ item }) => (
          <View style={{ width: columnWidth }}>
            {item.map((track) => (
              <PickRow key={track.id} track={track} onPress={() => onPlay(track)} />
            ))}
          </View>
        )}
      />
    </Animated.View>
  );
}

export function QuickPicksSkeleton({ title }: { title: string }) {
  const { width } = useWindowDimensions();
  return (
    <View>
      <SectionHeader title={title} />
      <View style={{ paddingHorizontal: space(4) }}>
        {Array.from({ length: PICK_ROWS }, (_, i) => (
          <View key={i} style={styles.pickRow}>
            <Skeleton width={48} height={48} radiusValue={10} />
            <View style={styles.pickText}>
              <Skeleton width={(width - space(4) * 2) * 0.5} height={14} />
              <Skeleton width={(width - space(4) * 2) * 0.3} height={12} style={{ marginTop: space(1.5) }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// -------------------------------------------------------------- ranking --

const RankRow = memo(function RankRow({ track, rank, last, onPress }: { track: Track; rank: number; last?: boolean; onPress: () => void }) {
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  return (
    <Press scale="row" onPress={onPress} hoverColor={whiteAlpha(0.06)} style={[styles.rankRow, !last && styles.rankDivider]}>
      <Text style={styles.rank}>{rank}</Text>
      <SquareArtwork track={track} size={48} style={styles.thumb} />
      <View style={styles.pickText}>
        <Text style={[type.body, { fontWeight: "600" }, active && { color: colors.accent }]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {artistLine(track.artists)}
        </Text>
      </View>
    </Press>
  );
});

// a compact ranked list: the number, a square cover, the song
export function RankedList({
  title,
  tracks,
  onPlay,
  onMore,
}: {
  title: string;
  tracks: Track[];
  onPlay: (track: Track) => void;
  onMore: () => void;
}) {
  const t = useT();
  return (
    <Animated.View entering={enterItem(1)}>
      <SectionHeader title={title} />
      <View style={styles.rankCard}>
        {tracks.map((track, i) => (
          <RankRow key={track.id} track={track} rank={i + 1} last={i === tracks.length - 1} onPress={() => onPlay(track)} />
        ))}
      </View>
      <Press scale="button" haptic="select" onPress={onMore} hitSlop={8} style={styles.more}>
        {({ hovered }) => <Text style={[styles.moreText, hovered && { textDecorationLine: "underline" }]}>{t("common.seeAll")}</Text>}
      </Press>
    </Animated.View>
  );
}

export function RankedSkeleton({ title }: { title: string }) {
  return (
    <View>
      <SectionHeader title={title} />
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={[styles.rankRow, { marginHorizontal: space(4) }]}>
          <Skeleton width={24} height={14} />
          <Skeleton width={48} height={48} radiusValue={10} />
          <View style={styles.pickText}>
            <Skeleton width="60%" height={14} />
            <Skeleton width="35%" height={12} style={{ marginTop: space(1.5) }} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ----------------------------------------------------------------- moods --

/** two rows of pills that scroll sideways together */
export function MoodPills({ title }: { title: string }) {
  const t = useT();
  const half = Math.ceil(MOODS.length / 2);
  const rows = [MOODS.slice(0, half), MOODS.slice(half)];
  return (
    <Animated.View entering={enterItem(1)}>
      <SectionHeader title={title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space(4) }}>
        <View style={{ gap: space(2) }}>
          {rows.map((row, i) => (
            <View key={i} style={styles.pillRow}>
              {row.map((mood) => (
                <Press
                  key={mood.id}
                  scale="button"
                  haptic="select"
                  onPress={() => router.push(`/category/${mood.id}`)}
                  baseColor={colors.surface}
                  hoverColor={colors.elevated}
                  style={styles.pill}
                >
                  <Text style={styles.pillText}>{t(mood.label)}</Text>
                </Press>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space(4), gap: space(3) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(3), paddingHorizontal: space(4) },
  shelfHead: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: space(4), marginTop: space(7), marginBottom: space(3.5), gap: space(3) },
  shelfTitle: { fontSize: 19, fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  shelfSub: { fontSize: 12.5, color: colors.tertiary, marginTop: 2 },
  shelfAction: { fontSize: 12, fontWeight: "600", color: colors.secondary },
  mixOverlay: { position: "absolute", left: 12, right: 12, bottom: 10 },
  mixEyebrow: { fontSize: 10.5, fontWeight: "600", color: whiteAlpha(0.6), fontVariant: ["tabular-nums"] },
  mixName: { fontSize: 14.5, fontWeight: "700", color: "#FFFFFF", marginTop: 1 },
  cardTitle: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 10 },
  cardSub: { fontSize: 11.5, color: colors.tertiary, marginTop: 2 },
  pickRow: { flexDirection: "row", alignItems: "center", height: 56, gap: space(3) },
  pickText: { flex: 1, minWidth: 0 },
  cover: { borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: whiteAlpha(0.08) },
  thumb: { borderRadius: 10 },
  rankCard: { marginHorizontal: space(4), borderRadius: 14, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: whiteAlpha(0.08) },
  rankRow: { flexDirection: "row", alignItems: "center", height: 64, paddingHorizontal: space(3), gap: space(3) },
  rankDivider: { borderBottomWidth: 1, borderBottomColor: whiteAlpha(0.06) },
  rank: { ...type.bodyStrong, width: 24, textAlign: "center", color: colors.secondary, fontVariant: ["tabular-nums"] },
  more: { paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(1), alignSelf: "flex-start" },
  moreText: { ...type.bodyStrong, fontWeight: "700" },
  pillRow: { flexDirection: "row", gap: space(2) },
  pill: { height: 38, paddingHorizontal: space(4), borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: whiteAlpha(0.08), alignItems: "center", justifyContent: "center" },
  pillText: { ...type.subhead, color: colors.text, fontWeight: "600" },
});
