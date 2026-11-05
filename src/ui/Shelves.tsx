import { FlatList, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import type { CollectionCard, Shelf, ShelfItem, Track } from "../services/types";
import { usePlayer } from "../store/player";
import { CollectionTile, SectionHeader, TrackTile } from "./components";
import { space } from "./theme";

export const BOTTOM_SPACE = 170;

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
  return (
    <View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space(4), gap: space(3) },
});
