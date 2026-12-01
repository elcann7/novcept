import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text, TextInput } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesktop, useDeskSearch } from "../../src/ui/desktop/desktop";
import { DeskShelfMeasured } from "../../src/ui/desktop/Cards";
import { search } from "../../src/services/youtube";
import type { SearchResults, Track } from "../../src/services/types";
import { artistLine } from "../../src/services/types";
import { Artwork, CollectionTile, EmptyState, Icon, IconButton, SectionHeader, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE, openCollection, shelfCards } from "../../src/ui/Shelves";
import { ProfileButton } from "../../src/ui/ProfileButton";
import { Image } from "expo-image";
import { useCategoryArt } from "../../src/services/categoryArt";
import { CATEGORIES, type Category } from "../../src/ui/categories";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type, whiteAlpha, fontSize, screenBg } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { usePlaylists } from "../../src/store/playlists";
import { readJson, writeJson } from "../../src/store/storage";

/** a neutral tile; a small tilted cover of the genre is its only color */
function CategoryTile({ category, wide }: { category: Category; wide: boolean }) {
  const art = useCategoryArt(category);
  return (
    <Pressable
      onPress={() => router.push(`/category/${category.id}`)}
      style={({ pressed }) => [styles.category, wide && { width: "23.6%" }, pressed && { opacity: 0.8 }]}
    >
      {art ? <Image source={{ uri: art }} style={styles.categoryArt} contentFit="cover" /> : null}
      <Text style={styles.categoryTitle}>{category.title}</Text>
    </Pressable>
  );
}

const HISTORY_KEY = "search.history.v2";

type HistoryItem = { query: string; track?: Track };

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const { addTo } = useLocalSearchParams<{ addTo?: string }>();
  const target = usePlaylists((s) => (addTo ? s.playlists.find((p) => p.id === addTo) : undefined));
  const [focused, setFocused] = useState(Boolean(addTo));
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => readJson(HISTORY_KEY, []));
  const latest = useRef(0);

  // pc: the search pill in the top bar owns the text; this page follows it
  const deskQuery = useDeskSearch((state) => state.query);
  useEffect(() => {
    if (!desktop) return;
    setQuery(deskQuery);
    setFocused(deskQuery.trim().length > 0 || Boolean(addTo));
    if (!deskQuery.trim()) {
      setSubmitted("");
      setResults(null);
    }
  }, [deskQuery, desktop]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchResults = (value: string) => {
    const id = ++latest.current;
    setSubmitted(value);
    setLoading(true);
    void search(value)
      .then((found) => id === latest.current && setResults(found))
      .catch(() => id === latest.current && setResults(null))
      .finally(() => id === latest.current && setLoading(false));
  };

  // results while typing
  useEffect(() => {
    const text = query.trim();
    if (!text || text === submitted) return;
    const timer = setTimeout(() => fetchResults(text), 400);
    return () => clearTimeout(timer);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const remember = (item: HistoryItem) => {
    const key = (entry: HistoryItem) => entry.track?.id ?? entry.query;
    const next = [item, ...history.filter((entry) => key(entry) !== key(item))].slice(0, 15);
    setHistory(next);
    writeJson(HISTORY_KEY, next);
  };

  const cancel = () => {
    Keyboard.dismiss();
    setFocused(false);
    setQuery("");
    setSubmitted("");
    setResults(null);
    if (addTo) router.back();
  };

  const playOrAdd = (track: Track) => {
    remember({ query: track.title, track });
    if (target) {
      usePlaylists.getState().addTracks(target.id, [track]);
      return;
    }
    void usePlayer.getState().playTrack(track);
  };

  const added = (track: Track) => Boolean(target?.tracks.some((t) => t.id === track.id));

  // the colored browse page
  if (!focused)
    return (
      <ScrollView style={styles.root} contentContainerStyle={{ paddingTop: desktop ? 8 : insets.top + space(2), paddingBottom: BOTTOM_SPACE }}>
        {desktop ? null : (
          <>
            <View style={styles.header}>
              <ProfileButton />
              <Text style={type.largeTitle}>Axtar</Text>
            </View>
            <Pressable
              onPress={() => setFocused(true)}
              style={styles.fakeField}
            >
              <Icon name="search" size={22} color={colors.secondary} />
              <Text style={styles.fakeText}>Nə dinləmək istəyirsən?</Text>
            </Pressable>
          </>
        )}
        <Text style={[type.title, styles.browseTitle, desktop && { marginTop: 16, paddingHorizontal: 24 }]}>Hamısına bax</Text>
        <View style={[styles.grid, desktop && { paddingHorizontal: 24 }]}>
          {CATEGORIES.map((category) => (
            <CategoryTile key={category.id} category={category} wide={desktop} />
          ))}
        </View>
      </ScrollView>
    );

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(2) }]}>
      {target ? <Text style={styles.addingTo}>“{target.name}” playlistinə əlavə et</Text> : null}
      {desktop ? <View style={{ height: 8 }} /> : <View style={styles.searchRow}>
        <View style={styles.field}>
          <Icon name="search" size={18} color={colors.secondary} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              if (!text) {
                setSubmitted("");
                setResults(null);
              }
            }}
            onSubmitEditing={() => {
              const value = query.trim();
              if (!value) return;
              remember({ query: value });
              if (value !== submitted) fetchResults(value);
            }}
            placeholder="Nə dinləmək istəyirsən?"
            placeholderTextColor={colors.secondary}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.input}
          />
          {query ? (
            <Pressable hitSlop={10} onPress={() => setQuery("")}>
              <Icon name="close-circle" size={18} color={colors.tertiary} />
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={cancel} hitSlop={8}>
          <Text style={styles.cancel}>Ləğv et</Text>
        </Pressable>
      </View>}

      {!submitted && desktop && query.trim() ? (
        <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} />
      ) : !submitted ? (
        <FlatList
          data={history}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => item.track?.id ?? `q:${item.query}`}
          ListHeaderComponent={history.length ? <Text style={[type.title, styles.recentTitle]}>Son axtarışlar</Text> : undefined}
          ListEmptyComponent={<EmptyState icon="musical-notes-outline" title="Nə dinləmək istəyirsən?" body="Mahnı, sənətçi və ya albom adı yaz." />}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => (item.track ? playOrAdd(item.track) : (setQuery(item.query), fetchResults(item.query)))}
              style={styles.historyRow}
            >
              {item.track ? (
                <Artwork uri={item.track.artwork} size={52} />
              ) : (
                <View style={styles.queryIcon}>
                  <Icon name="search" size={20} color={colors.secondary} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.body, { fontWeight: "600" }]} numberOfLines={1}>
                  {item.track?.title ?? item.query}
                </Text>
                {item.track ? (
                  <Text style={type.subhead} numberOfLines={1}>
                    Mahnı • {artistLine(item.track.artists)}
                  </Text>
                ) : null}
              </View>
              {item.track ? (
                <IconButton name="add-circle-outline" size={24} color={colors.secondary} onPress={() => usePlayer.getState().addToQueue(item.track!)} label="Add to queue" />
              ) : null}
              <IconButton
                name="close"
                size={20}
                color={colors.secondary}
                onPress={() => {
                  const next = history.filter((entry) => entry !== item);
                  setHistory(next);
                  writeJson(HISTORY_KEY, next);
                }}
                label="Remove"
              />
            </Pressable>
          )}
        />
      ) : loading && !results ? (
        <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} />
      ) : results ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: BOTTOM_SPACE }}>
          {results.top && !target ? (
            <>
              <SectionHeader title="Ən uyğun nəticə" />
              <Pressable
                onPress={() => (results.top!.type === "track" ? playOrAdd(results.top!.track) : openCollection(results.top!.collection))}
                style={({ pressed }) => [styles.top, pressed && { opacity: 0.8 }]}
              >
                <Artwork
                  uri={results.top.type === "track" ? results.top.track.artwork : results.top.collection.artwork}
                  size={92}
                  round={results.top.type === "collection" && results.top.collection.kind === "artist"}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={type.title} numberOfLines={2}>
                    {results.top.type === "track" ? results.top.track.title : results.top.collection.title}
                  </Text>
                  <Text style={type.subhead} numberOfLines={1}>
                    {results.top.type === "track"
                      ? ["Mahnı", artistLine(results.top.track.artists)].filter(Boolean).join(" · ")
                      : results.top.collection.kind === "artist"
                        ? "Sənətçi"
                        : results.top.collection.subtitle}
                  </Text>
                </View>
              </Pressable>
            </>
          ) : null}

          {results.songs.length ? <SectionHeader title="Mahnılar" /> : null}
          {results.songs.slice(0, target ? 20 : 8).map((track) =>
            target ? (
              <View key={track.id} style={styles.addRow}>
                <View style={{ flex: 1 }}>
                  <TrackRow track={track} onPress={() => playOrAdd(track)} />
                </View>
                <IconButton
                  name={added(track) ? "checkmark-circle" : "add-circle-outline"}
                  size={26}
                  color={added(track) ? colors.secondary : colors.text}
                  onPress={() => playOrAdd(track)}
                  style={{ marginRight: space(3) }}
                  label="Add"
                />
              </View>
            ) : (
              <TrackRow key={track.id} track={track} onPress={() => playOrAdd(track)} onMore={() => openTrackMenu(track)} />
            ),
          )}

          {!target
            ? (
                [
                  ["Sənətçilər", results.artists],
                  ["Albomlar", results.albums],
                  ["Playlistlər", results.playlists],
                ] as const
              ).map(([title, cards]) =>
                cards.length ? (
                  desktop ? (
                    <DeskShelfMeasured
                      key={title}
                      title={title}
                      items={shelfCards({ title, items: cards.map((collection) => ({ type: "collection" as const, collection })) })}
                    />
                  ) : (
                  <View key={title}>
                    <SectionHeader title={title} />
                    <FlatList
                      horizontal
                      data={cards}
                      keyExtractor={(card) => card.id}
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ paddingHorizontal: space(4), gap: space(3) }}
                      renderItem={({ item }) => <CollectionTile card={item} width={140} onPress={() => openCollection(item)} />}
                    />
                  </View>
                  )
                ) : null,
              )
            : null}
        </ScrollView>
      ) : (
        <EmptyState icon="alert-circle-outline" title="Axtarış alınmadı" body="İnterneti yoxla və yenidən cəhd et." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  header: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
  fakeField: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginHorizontal: space(4),
    marginTop: space(4),
    height: 48,
    borderRadius: radius.sm + 2,
    paddingHorizontal: space(3.5),
    backgroundColor: whiteAlpha(0.12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: whiteAlpha(0.16),
  },
  fakeText: { color: colors.secondary, fontSize: fontSize.md, fontWeight: "600" },
  browseTitle: { paddingHorizontal: space(4), marginTop: space(7), marginBottom: space(3) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(3), paddingHorizontal: space(4) },
  category: {
    width: "47.8%",
    height: 96,
    borderRadius: radius.md,
    overflow: "hidden",
    padding: space(3.5),
    backgroundColor: colors.surface,
  },
  categoryArt: { position: "absolute", right: -14, bottom: -12, width: 68, height: 68, borderRadius: radius.sm, transform: [{ rotate: "24deg" }], backgroundColor: colors.elevated },
  categoryTitle: { color: colors.white, fontSize: fontSize.md, fontWeight: "700", letterSpacing: -0.2, maxWidth: "85%" },
  addingTo: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "700", paddingHorizontal: space(4), marginBottom: space(2) },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    paddingHorizontal: space(3),
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.elevated,
  },
  input: { flex: 1, color: colors.text, fontSize: fontSize.md, paddingVertical: 0 },
  cancel: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  recentTitle: { paddingHorizontal: space(4), marginTop: space(5), marginBottom: space(2) },
  historyRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), paddingVertical: space(2) },
  queryIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: space(4), marginHorizontal: space(4), padding: space(4), borderRadius: radius.lg, backgroundColor: colors.surface },
  addRow: { flexDirection: "row", alignItems: "center" },
});
