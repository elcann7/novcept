import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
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
import { Press } from "../../src/ui/Press";
import { RowsSkeleton } from "../../src/ui/Skeleton";
import { enterItem } from "../../src/ui/motion";
import { colors, panel, radius, space, type, whiteAlpha, screenBg } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { usePlaylists } from "../../src/store/playlists";
import { readJson, writeJson } from "../../src/store/storage";
import { useT } from "../../src/i18n";

/** a neutral tile; a small tilted cover of the genre is its only color */
function CategoryTile({ category, wide, order }: { category: Category; wide: boolean; order: number }) {
  const t = useT();
  const art = useCategoryArt(category);
  return (
    <Animated.View entering={enterItem(order)} style={[styles.categoryCell, wide && { width: "23.6%" }]}>
    <Press
      scale="tile"
      haptic="select"
      onPress={() => router.push(`/category/${category.id}`)}
      baseColor={colors.surface}
      hoverColor={colors.elevated}
      style={styles.category}
    >
      {art ? <Image source={{ uri: art }} style={styles.categoryArt} contentFit="cover" /> : null}
      <Text style={styles.categoryTitle}>{t(category.label)}</Text>
    </Press>
    </Animated.View>
  );
}

const HISTORY_KEY = "search.history.v2";

type HistoryItem = { query: string; track?: Track };

export default function SearchScreen() {
  const t = useT();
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
              <ProfileButton size={36} />
              <Text style={type.largeTitle}>{t("tab.search")}</Text>
            </View>
            <Press
              scale="row"
              onPress={() => setFocused(true)}
              baseColor={whiteAlpha(0.1)}
              hoverColor={whiteAlpha(0.14)}
              style={styles.fakeField}
            >
              <Icon name="search" size={22} color={colors.secondary} />
              <Text style={styles.fakeText}>{t("search.placeholder")}</Text>
            </Press>
          </>
        )}
        <Text style={[type.title, styles.browseTitle, desktop && { marginTop: 16, paddingHorizontal: 24 }]}>{t("search.browseAll")}</Text>
        <View style={[styles.grid, desktop && { paddingHorizontal: 24 }]}>
          {CATEGORIES.map((category, i) => (
            <CategoryTile key={category.id} category={category} wide={desktop} order={i} />
          ))}
        </View>
      </ScrollView>
    );

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(2) }]}>
      {target ? <Text style={styles.addingTo}>{t("search.addingTo", { name: target.name })}</Text> : null}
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
            placeholder={t("search.placeholder")}
            placeholderTextColor={colors.secondary}
            returnKeyType="search"
            autoCorrect={false}
            style={styles.input}
          />
          {query ? (
            <Press scale="button" hitSlop={10} onPress={() => setQuery("")} accessibilityLabel={t("common.clear")}>
              <Icon name="close-circle" size={18} color={colors.tertiary} />
            </Press>
          ) : null}
        </View>
        <Press scale="button" onPress={cancel} hitSlop={8}>
          <Text style={styles.cancel}>{t("common.cancel")}</Text>
        </Press>
      </View>}

      {!submitted && desktop && query.trim() ? (
        <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} />
      ) : !submitted ? (
        <FlatList
          data={history}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => item.track?.id ?? `q:${item.query}`}
          ListHeaderComponent={history.length ? <Text style={[type.title, styles.recentTitle]}>{t("search.recent")}</Text> : undefined}
          ListEmptyComponent={<EmptyState icon="musical-notes-outline" title={t("search.placeholder")} body={t("search.emptyBody")} />}
          renderItem={({ item }) => (
            <Press
              scale="row"
              onPress={() => (item.track ? playOrAdd(item.track) : (setQuery(item.query), fetchResults(item.query)))}
              hoverColor={whiteAlpha(0.06)}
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
                    {t("common.song")} • {artistLine(item.track.artists)}
                  </Text>
                ) : null}
              </View>
              {item.track ? (
                <IconButton name="add-circle-outline" size={24} color={colors.secondary} onPress={() => usePlayer.getState().addToQueue(item.track!)} label={t("trackMenu.addToQueue")} haptic="success" />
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
                label={t("common.remove")}
              />
            </Press>
          )}
        />
      ) : loading && !results ? (
        <View style={{ marginTop: space(4) }}>
          <RowsSkeleton count={8} />
        </View>
      ) : results ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: BOTTOM_SPACE }}>
          {results.top && !target ? (
            <>
              <SectionHeader title={t("search.topResult")} />
              <Press
                scale="tile"
                haptic="select"
                onPress={() => (results.top!.type === "track" ? playOrAdd(results.top!.track) : openCollection(results.top!.collection))}
                style={styles.top}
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
                      ? [t("common.song"), artistLine(results.top.track.artists)].filter(Boolean).join(" · ")
                      : results.top.collection.kind === "artist"
                        ? t("common.artist")
                        : results.top.collection.subtitle}
                  </Text>
                </View>
              </Press>
            </>
          ) : null}

          {results.songs.length ? <SectionHeader title={t("common.songsTitle")} /> : null}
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
                  haptic="success"
                  label={t("common.add")}
                />
              </View>
            ) : (
              <TrackRow key={track.id} track={track} enter={results.songs.indexOf(track)} onPress={() => playOrAdd(track)} onMore={() => openTrackMenu(track)} />
            ),
          )}

          {!target
            ? (
                [
                  [t("common.artists"), results.artists],
                  [t("common.albums"), results.albums],
                  [t("common.playlists"), results.playlists],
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
        <EmptyState icon="alert-circle-outline" title={t("search.failed")} body={t("search.failedBody")} />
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
  fakeText: { ...type.body, color: colors.secondary, fontSize: 16, fontWeight: "600" },
  browseTitle: { paddingHorizontal: space(4), marginTop: space(8), marginBottom: space(3) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(3), paddingHorizontal: space(4) },
  categoryCell: { width: "47.8%" },
  category: {
    width: "100%",
    height: 96,
    borderRadius: radius.md,
    overflow: "hidden",
    padding: space(3.5),
    backgroundColor: colors.surface,
  },
  categoryArt: { position: "absolute", right: -14, bottom: -12, width: 68, height: 68, borderRadius: radius.sm, transform: [{ rotate: "24deg" }], backgroundColor: colors.elevated },
  categoryTitle: { ...type.headline, fontWeight: "700", maxWidth: "85%" },
  addingTo: { ...type.subhead, fontSize: 13, fontWeight: "700", paddingHorizontal: space(4), marginBottom: space(2) },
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
  input: { ...type.body, flex: 1, fontSize: 16, paddingVertical: 0 },
  cancel: { ...type.bodyStrong },
  recentTitle: { paddingHorizontal: space(4), marginTop: space(5), marginBottom: space(3) },
  historyRow: { flexDirection: "row", alignItems: "center", gap: space(3), marginHorizontal: space(2), paddingHorizontal: space(2), paddingVertical: space(2), borderRadius: radius.md },
  queryIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: space(4), marginHorizontal: space(4), padding: space(4), borderRadius: radius.lg, backgroundColor: colors.surface },
  addRow: { flexDirection: "row", alignItems: "center" },
});
