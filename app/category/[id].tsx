import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { search, searchSongs } from "../../src/services/youtube";
import { categoryById } from "../../src/ui/categories";
import { useAsync } from "../../src/ui/useAsync";
import { CollectionTile, EmptyState, Icon, IconButton, SectionHeader, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE, openCollection } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, space, type, blackAlpha, fontSize, screenBg } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";

// a genre / mood from the search tab: its songs and playlists
export default function CategoryScreen() {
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
        <EmptyState icon="alert-circle-outline" title="Tapılmadı" />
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
            <LinearGradient colors={[category.color, colors.bg]} style={[styles.hero, { paddingTop: insets.top + space(16) }]}>
              <Text style={styles.title}>{category.title}</Text>
              {songs.length ? (
                <Pressable onPress={() => play(0)} style={styles.play}>
                  <Icon name="play" size={26} color={colors.onAccent} />
                </Pressable>
              ) : null}
            </LinearGradient>
            {data.data?.playlists.length ? (
              <>
                <SectionHeader title="Playlistlər" />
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
            {songs.length ? <SectionHeader title="Mahnılar" /> : null}
            {data.loading ? <ActivityIndicator color={colors.secondary} style={{ marginTop: space(10) }} /> : null}
          </View>
        }
        renderItem={({ item, index }) => <TrackRow track={item} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
      <View style={[styles.back, { top: insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={24} onPress={() => router.back()} style={styles.backButton} label="Back" />
      </View>
      <View style={[styles.mini, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  hero: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: space(4), paddingBottom: space(4) },
  title: { ...type.largeTitle, fontSize: fontSize.hero, flex: 1 },
  play: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  back: { position: "absolute", left: space(2) },
  backButton: { backgroundColor: blackAlpha(0.35), borderRadius: 20, width: 38, height: 38 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
