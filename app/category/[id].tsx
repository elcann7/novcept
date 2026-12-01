import { FlatList, StyleSheet, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { search, searchSongs } from "../../src/services/youtube";
import { categoryById } from "../../src/ui/categories";
import { useT } from "../../src/i18n";
import { useAsync } from "../../src/ui/useAsync";
import { BackButton, CollectionTile, EmptyState, PlayFab, SectionHeader, TrackRow } from "../../src/ui/components";
import { RowsSkeleton } from "../../src/ui/Skeleton";
import { BOTTOM_SPACE, openCollection } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, space, type, screenBg } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";

// a genre / mood from the search tab: its songs and playlists
export default function CategoryScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const category = categoryById(id ?? "");
  const insets = useSafeAreaInsets();
  const data = useAsync(async () => {
    if (!category) throw new Error("unknown category");
    const [songs, more] = await Promise.all([searchSongs(category.query), search(category.query).catch(() => null)]);
    return { songs, playlists: more?.playlists ?? [] };
  }, [category?.id]);

  if (!category)
    return (
      <View style={styles.root}>
        <EmptyState icon="alert-circle-outline" title={t("common.notFound")} />
      </View>
    );

  const songs = data.data?.songs ?? [];
  const play = (index: number) => void usePlayer.getState().playTracks(songs, index, { radio: true });

  return (
    <View style={styles.root}>
      <FlatList
        data={songs}
        keyExtractor={(track) => track.id}
        ListHeaderComponent={
          <View>
            <View style={[styles.hero, { paddingTop: insets.top + space(16) }]}>
              <Text style={styles.title}>{t(category.label)}</Text>
              {songs.length ? (
                <PlayFab onPress={() => play(0)} />
              ) : null}
            </View>
            {data.data?.playlists.length ? (
              <>
                <SectionHeader title={t("common.playlists")} />
                <FlatList
                  horizontal
                  data={data.data.playlists}
                  keyExtractor={(card) => card.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: space(4), gap: space(3) }}
                  renderItem={({ item }) => <CollectionTile card={item} width={140} onPress={() => openCollection(item)} />}
                />
              </>
            ) : null}
            {songs.length ? <SectionHeader title={t("common.songsTitle")} /> : null}
            {data.loading ? <View style={{ marginTop: space(6) }}><RowsSkeleton count={8} /></View> : null}
          </View>
        }
        renderItem={({ item, index }) => <TrackRow track={item} enter={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
      <BackButton top={insets.top + space(1)} />
      <View style={[styles.mini, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  hero: { backgroundColor: colors.surface, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: space(4), paddingBottom: space(4) },
  title: { ...type.display, flex: 1 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
