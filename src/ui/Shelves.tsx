import { FlatList, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import type { CollectionCard, Shelf, ShelfItem, Track } from "../services/types";
import { usePlayer } from "../store/player";
import { Artwork, CollectionTile, SectionHeader, TrackTile } from "./components";
import { IS_PC, space } from "./theme";
import { enterItem } from "./motion";
import { useDesktop } from "./desktop/desktop";
import { DeskShelfMeasured, type CardItem } from "./desktop/Cards";
import { album, artist, playlist } from "../services/youtube";
import { artistLine } from "../services/types";

/** room under a page so the last row clears the phone's tab bar + mini player (pc: just breathing room) */
export const BOTTOM_SPACE = IS_PC ? 32 : 170;

const collectionLoaders = { album, playlist, artist };

/** pc: shelf items as hover cards */
export function shelfCards(shelf: Shelf): CardItem[] {
  const tracks = shelf.items.flatMap((item) => (item.type === "track" ? [item.track] : []));
  return shelf.items.map((item, i) =>
    item.type === "track"
      ? {
          key: item.track.id + i,
          title: item.track.title,
          subtitle: artistLine(item.track.artists),
          art: (size) => <Artwork uri={item.track.artwork} size={size} style={{ borderRadius: 6 }} />,
          onPress: () => playFromShelf(tracks, item.track),
          onPlay: () => playFromShelf(tracks, item.track),
        }
      : {
          key: item.collection.id + i,
          title: item.collection.title,
          subtitle: item.collection.subtitle,
          round: item.collection.kind === "artist",
          art: (size) => <Artwork uri={item.collection.artwork} size={size} round={item.collection.kind === "artist"} style={{ borderRadius: item.collection.kind === "artist" ? size / 2 : 6 }} />,
          onPress: () => openCollection(item.collection),
          onPlay: () =>
            void collectionLoaders[item.collection.kind](item.collection.id)
              .then((c) => {
                if (c.tracks.length) void usePlayer.getState().playTracks(c.tracks, 0, { radio: true });
              })
              .catch(() => undefined),
        },
  );
}

export function openCollection(card: CollectionCard) {
  router.push(`/collection/${card.kind}/${encodeURIComponent(card.id)}`);
}

export function playFromShelf(tracks: Track[], track: Track) {
  // a shelf of songs plays as a queue; the radio carries on after it
  const index = tracks.findIndex((item) => item.id === track.id);
  void usePlayer.getState().playTracks(tracks, Math.max(0, index), { radio: true });
}

export function ShelfRow({ shelf, size = 150 }: { shelf: Shelf; size?: number }) {
  const tracks = shelf.items.flatMap((item) => (item.type === "track" ? [item.track] : []));
  const desktop = useDesktop();
  // pc: one row of hover cards that fits the page width
  if (desktop) return <DeskShelfMeasured title={shelf.title} items={shelfCards(shelf)} />;
  return (
    <Animated.View entering={enterItem(0)}>
      <SectionHeader title={shelf.title} />
      <FlatList<ShelfItem>
        horizontal
        data={shelf.items}
        keyExtractor={(item, i) => (item.type === "track" ? item.track.id : item.collection.id) + i}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) =>
          item.type === "track" ? (
            <TrackTile track={item.track} width={size} onPress={() => playFromShelf(tracks, item.track)} />
          ) : (
            <CollectionTile card={item.collection} width={size} onPress={() => openCollection(item.collection)} />
          )
        }
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space(4), gap: space(3) },
});
