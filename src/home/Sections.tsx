import { memo } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../ui/Text";
import { router } from "expo-router";
import type { Mix } from "../services/mixes";
import { artistLine, type CollectionCard, type Track } from "../services/types";
import { MixCover } from "../ui/HomeTiles";
import { PlaylistCover } from "../ui/PlaylistCover";
import type { Playlist } from "../store/playlists";
import { CollectionTile, IconButton, SectionHeader } from "../ui/components";
import { SquareArtwork } from "../ui/SquareArtwork";
import { Skeleton } from "../ui/Skeleton";
import { openTrackMenu } from "../ui/TrackMenu";
import { openCollection } from "../ui/Shelves";
import { MOODS } from "../ui/categories";
import { usePlayer } from "../store/player";
import { colors, fontSize, radius, space, type } from "../ui/theme";

const CARD = 150;

// ---------------------------------------------------------------- mixes --

/** the card's cover is its own component, so the artwork style can change in one place */
export const MixCard = memo(function MixCard({ mix, size = CARD, onPress }: { mix: Mix; size?: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: size, opacity: pressed ? 0.75 : 1 }]}>
      <MixCover mix={mix} size={size} />
      <Text style={[type.body, styles.cardTitle]} numberOfLines={1}>
        {mix.title}
      </Text>
      <Text style={[styles.cardSub, { marginTop: 2 }]} numberOfLines={2}>
        {mix.subtitle}
      </Text>
    </Pressable>
  );
});

export function MixShelf({ title, mixes }: { title: string; mixes: Mix[] }) {
  return (
    <View>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={mixes}
        keyExtractor={(mix) => mix.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => <MixCard mix={item} onPress={() => router.push(`/mix/${item.id}`)} />}
      />
    </View>
  );
}

/** the same cards as a two-column grid (the "Mikslər" filter) */
export function MixGrid({ mixes }: { mixes: Mix[] }) {
  const { width } = useWindowDimensions();
  const size = Math.floor((width - space(4) * 2 - space(3)) / 2);
  return (
    <View style={styles.grid}>
      {mixes.map((mix) => (
        <MixCard key={mix.id} mix={mix} size={size} onPress={() => router.push(`/mix/${mix.id}`)} />
      ))}
    </View>
  );
}

// -------------------------------------------------------- track shelves --

const TrackCard = memo(function TrackCard({ track, onPress }: { track: Track; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width: CARD, opacity: pressed ? 0.75 : 1 }]}>
      <SquareArtwork track={track} size={CARD} />
      <Text style={[type.body, styles.cardTitle]} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={type.subhead} numberOfLines={1}>
        {artistLine(track.artists)}
      </Text>
    </Pressable>
  );
});

export function TrackShelf({ title, tracks, onPlay }: { title: string; tracks: Track[]; onPlay: (track: Track) => void }) {
  return (
    <View>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={tracks}
        keyExtractor={(track) => track.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        initialNumToRender={4}
        renderItem={({ item }) => <TrackCard track={item} onPress={() => onPlay(item)} />}
      />
    </View>
  );
}

export function CollectionShelf({ title, cards }: { title: string; cards: CollectionCard[] }) {
  return (
    <View>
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
    </View>
  );
}

/** the user's own playlists, with their collage covers */
export function PlaylistShelf({ title, playlists }: { title: string; playlists: Playlist[] }) {
  return (
    <View>
      <SectionHeader title={title} />
      <FlatList
        horizontal
        data={playlists}
        keyExtractor={(pl) => pl.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push(`/playlist/${item.id}`)} style={({ pressed }) => [{ width: CARD, opacity: pressed ? 0.75 : 1 }]}>
            <PlaylistCover playlist={item} size={CARD} />
            <Text style={[type.body, styles.cardTitle]} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={type.subhead} numberOfLines={1}>
              {item.tracks.length} mahnı
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

export function ShelfSkeleton({ title }: { title: string }) {
  return (
    <View>
      <SectionHeader title={title} />
      <View style={styles.row}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: CARD }}>
            <Skeleton width={CARD} height={CARD} radiusValue={radius.md} />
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
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.pickRow, pressed && { opacity: 0.7 }]}>
      <SquareArtwork track={track} size={48} />
      <View style={styles.pickText}>
        <Text style={[type.body, { fontWeight: "600" }, active && { color: colors.accent }]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {artistLine(track.artists)}
        </Text>
      </View>
      <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={() => openTrackMenu(track)} label="Daha çox" />
    </Pressable>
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
    <View>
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
    </View>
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
            <Skeleton width={48} height={48} />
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

const RankRow = memo(function RankRow({ track, rank, onPress }: { track: Track; rank: number; onPress: () => void }) {
  const active = usePlayer((state) => state.queue[state.index]?.id === track.id);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.rankRow, pressed && { backgroundColor: colors.elevated }]}>
      <Text style={styles.rank}>{rank}</Text>
      <SquareArtwork track={track} size={48} />
      <View style={styles.pickText}>
        <Text style={[type.body, { fontWeight: "600" }, active && { color: colors.accent }]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {artistLine(track.artists)}
        </Text>
      </View>
    </Pressable>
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
  return (
    <View>
      <SectionHeader title={title} />
      {tracks.map((track, i) => (
        <RankRow key={track.id} track={track} rank={i + 1} onPress={() => onPlay(track)} />
      ))}
      <Pressable onPress={onMore} hitSlop={8} style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}>
        <Text style={styles.moreText}>Hamısına bax</Text>
      </Pressable>
    </View>
  );
}

export function RankedSkeleton({ title }: { title: string }) {
  return (
    <View>
      <SectionHeader title={title} />
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={styles.rankRow}>
          <Skeleton width={24} height={14} />
          <Skeleton width={48} height={48} />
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
  const half = Math.ceil(MOODS.length / 2);
  const rows = [MOODS.slice(0, half), MOODS.slice(half)];
  return (
    <View>
      <SectionHeader title={title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space(4) }}>
        <View style={{ gap: space(2) }}>
          {rows.map((row, i) => (
            <View key={i} style={styles.pillRow}>
              {row.map((mood) => (
                <Pressable
                  key={mood.id}
                  onPress={() => router.push(`/category/${mood.id}`)}
                  style={({ pressed }) => [styles.pill, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.pillText}>{mood.title}</Text>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space(4), gap: space(3) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(3), paddingHorizontal: space(4) },
  cardTitle: { fontWeight: "600", marginTop: space(2) },
  cardSub: { color: colors.secondary, fontSize: fontSize.small, marginTop: space(2), lineHeight: 17 },
  pickRow: { flexDirection: "row", alignItems: "center", height: 56, gap: space(3) },
  pickText: { flex: 1, minWidth: 0 },
  rankRow: { flexDirection: "row", alignItems: "center", height: 64, paddingHorizontal: space(4), gap: space(3) },
  rank: { width: 24, textAlign: "center", color: colors.secondary, fontSize: fontSize.body, fontWeight: "600", fontVariant: ["tabular-nums"] },
  more: { paddingHorizontal: space(4), paddingTop: space(3), paddingBottom: space(1), alignSelf: "flex-start" },
  moreText: { color: colors.text, fontSize: fontSize.body, fontWeight: "700" },
  pillRow: { flexDirection: "row", gap: space(2) },
  pill: { height: 40, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  pillText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
});
