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
import { DeskShelfMeasured, FilterChips } from "../../src/ui/desktop/Cards";
import { search } from "../../src/services/youtube";
import { isRealArtistCard } from "../../src/services/cleanFilter";
import type { SearchResults, Track } from "../../src/services/types";
import { artistLine } from "../../src/services/types";
import { Artwork, CollectionTile, EmptyState, Icon, IconButton, SectionHeader, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE, openCollection, shelfCards } from "../../src/ui/Shelves";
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
  const tile = (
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
  );
  // Avoid Reanimated layout entering on web/desktop (prevents stacked cards when clearing search)
  if (wide) return <View style={[styles.categoryCell, { width: "23.6%" }]}>{tile}</View>;
  return (
    <Animated.View entering={enterItem(order)} style={styles.categoryCell}>
      {tile}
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
  const [tab, setTab] = useState<"all" | "songs" | "artists" | "albums" | "playlists">("all");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => readJson(HISTORY_KEY, []));
  const latest = useRef(0);

  // pc: the search pill in the top bar owns the text; this page follows it cleanly
  const deskQuery = useDeskSearch((state) => state.query);
  useEffect(() => {
    if (!desktop) return;
    const trimmed = deskQuery.trim();
    setQuery(deskQuery);
    setFocused(trimmed.length > 0 || Boolean(addTo));
    if (!trimmed) {
      // Cancel any in-flight searches so stale results never pop back in after clearing
      latest.current += 1;
      setLoading(false);
      setSubmitted("");
      setResults(null);
      setTab("all");
    }
  }, [deskQuery, desktop]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchResults = (value: string) => {
    const id = ++latest.current;
    setSubmitted(value);
    setLoading(true);
    void search(value)
      .then((found) => {
        if (id !== latest.current) return;
        setResults(found);
      })
      .catch(() => {
        if (id !== latest.current) return;
        setResults(null);
      })
      .finally(() => {
        if (id !== latest.current) return;
        setLoading(false);
      });
  };

  // debounced search while typing (minimum 2 characters to prevent noisy churn)
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || text === submitted) return;
    const timer = setTimeout(() => fetchResults(text), 420);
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
              <Text style={styles.screenTitle}>Search</Text>
            </View>
            <Press
              scale="row"
              onPress={() => setFocused(true)}
              baseColor={colors.surface}
              hoverColor={colors.elevated}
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
          ListHeaderComponent={
            history.length ? (
              <View style={styles.recentHead}>
                <Text style={styles.recentTitle}>Recent Searches</Text>
                <Press
                  scale="button"
                  haptic="select"
                  hitSlop={8}
                  onPress={() => {
                    setHistory([]);
                    writeJson(HISTORY_KEY, []);
                  }}
                >
                  <Text style={styles.clearText}>Clear</Text>
                </Press>
              </View>
            ) : undefined
          }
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
                <IconButton
                  name={target ? (added(item.track) ? "checkmark-circle" : "add-circle-outline") : "add-circle-outline"}
                  size={24}
                  color={target && added(item.track) ? "#4ade80" : colors.secondary}
                  onPress={() => (target ? playOrAdd(item.track!) : usePlayer.getState().addToQueue(item.track!))}
                  label={target ? (added(item.track) ? "Added" : t("common.add")) : t("trackMenu.addToQueue")}
                  haptic="success"
                />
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
          {!target ? (
            <View style={{ paddingHorizontal: desktop ? 24 : space(4), paddingTop: 4, paddingBottom: 14 }}>
              <FilterChips
                options={[
                  ["all", t("common.all")],
                  ["songs", t("common.songsTitle")],
                  ["albums", t("common.albums")],
                  ["artists", t("common.artists")],
                  ["playlists", t("common.playlists")],
                ]}
                value={tab}
                onChange={setTab}
              />
            </View>
          ) : null}

          {tab === "all" && results.top && !target ? (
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

          {(tab === "all" || tab === "songs") && results.songs.length ? <SectionHeader title={t("common.songsTitle")} /> : null}
          {(tab === "all" || tab === "songs")
            ? results.songs.slice(0, target || tab === "songs" ? 30 : 8).map((track) =>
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
                  <TrackRow key={track.id} track={track} enter={desktop ? undefined : results.songs.indexOf(track)} onPress={() => playOrAdd(track)} onMore={() => openTrackMenu(track)} />
                ),
              )
            : null}

          {!target
            ? (
                [
                  ["artists", t("common.artists"), results.artists.filter(isRealArtistCard)],
                  ["albums", t("common.albums"), results.albums],
                  ["playlists", t("common.playlists"), results.playlists],
                ] as const
              )
                .filter(([kind]) => tab === "all" || tab === kind)
                .map(([kind, title, cards]) =>
                  cards.length ? (
                    desktop ? (
                      <DeskShelfMeasured
                        key={title}
                        title={title}
                        max={tab === "all" ? 12 : 30}
                        onShowAll={tab === "all" ? () => setTab(kind) : undefined}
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
    borderRadius: 12,
    paddingHorizontal: space(3.5),
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
  },
  fakeText: { ...type.body, color: colors.secondary, fontSize: 16, fontWeight: "600" },
  browseTitle: { paddingHorizontal: space(4), marginTop: space(8), marginBottom: space(3), fontSize: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space(3), paddingHorizontal: space(4) },
  categoryCell: { width: "47.8%" },
  category: {
    width: "100%",
    height: 96,
    borderRadius: 14,
    overflow: "hidden",
    padding: space(3.5),
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  // desaturated and dim: the artwork hints at the genre, it never paints the tile
  categoryArt: { position: "absolute", right: -14, bottom: -12, width: 68, height: 68, borderRadius: 10, opacity: 0.45, transform: [{ rotate: "24deg" }], backgroundColor: colors.elevated },
  categoryTitle: { ...type.headline, fontWeight: "600", maxWidth: "85%" },
  addingTo: { ...type.subhead, fontSize: 13, fontWeight: "700", paddingHorizontal: space(4), marginBottom: space(2) },
  searchRow: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingHorizontal: space(3.5),
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
  },
  input: { ...type.body, flex: 1, fontSize: 16, paddingVertical: 0, paddingLeft: 0 },
  cancel: { ...type.bodyStrong },
  screenTitle: { fontSize: 26, fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  recentHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(4), marginTop: space(5), marginBottom: space(3) },
  recentTitle: { fontSize: 18, fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  clearText: { fontSize: 12.5, fontWeight: "600", color: colors.secondary },
  historyRow: { flexDirection: "row", alignItems: "center", gap: space(3), marginHorizontal: space(2), paddingHorizontal: space(2), paddingVertical: space(2), borderRadius: radius.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: whiteAlpha(0.06) },
  queryIcon: { width: 52, height: 52, borderRadius: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: whiteAlpha(0.08), alignItems: "center", justifyContent: "center" },
  top: { flexDirection: "row", alignItems: "center", gap: space(4), marginHorizontal: space(4), padding: space(4), borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: whiteAlpha(0.08) },
  addRow: { flexDirection: "row", alignItems: "center" },
});
