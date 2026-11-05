import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { search } from "../../src/services/youtube";
import type { SearchResults } from "../../src/services/types";
import { artistLine } from "../../src/services/types";
import { Artwork, CollectionTile, EmptyState, Icon, SectionHeader, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE, openCollection } from "../../src/ui/Shelves";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type } from "../../src/ui/theme";
import { usePlayer } from "../../src/store/player";
import { readJson, writeJson } from "../../src/store/storage";

const HISTORY_KEY = "search.history";

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<string[]>(() => readJson(HISTORY_KEY, []));

  const latest = useRef(0);

  const fetchResults = (value: string) => {
    const id = ++latest.current;
    setSubmitted(value);
    setLoading(true);
    void search(value)
      .then((found) => id === latest.current && setResults(found))
      .catch(() => id === latest.current && setResults(null))
      .finally(() => id === latest.current && setLoading(false));
  };

  // results while typing (no need to press search)
  useEffect(() => {
    const text = query.trim();
    if (!text) return;
    if (text === submitted) return;
    const timer = setTimeout(() => fetchResults(text), 400);
    return () => clearTimeout(timer);
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const remember = (value: string) => {
    const nextHistory = [value, ...history.filter((item) => item !== value)].slice(0, 12);
    setHistory(nextHistory);
    writeJson(HISTORY_KEY, nextHistory);
  };

  const run = (text: string) => {
    const value = text.trim();
    if (!value) return;
    Keyboard.dismiss();
    setQuery(value);
    remember(value);
    if (value !== submitted) fetchResults(value);
  };

  const top = results?.top;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(3) }]}>
      <Text style={[type.largeTitle, styles.title]}>Axtar</Text>
      <View style={styles.field}>
        <Icon name="search" size={18} color={colors.secondary} />
        <TextInput
          value={query}
          onChangeText={(text) => {
            setQuery(text);
            if (!text) {
              setSubmitted("");
              setResults(null);
            }
          }}
          onSubmitEditing={() => run(query)}
          placeholder="Mahnılar, sənətçilər, albomlar"
          placeholderTextColor={colors.tertiary}
          returnKeyType="search"
          autoCorrect={false}
          style={styles.input}
        />
        {query ? (
          <Pressable
            hitSlop={10}
            onPress={() => {
              setQuery("");
              setSubmitted("");
              setResults(null);
            }}
          >
            <Icon name="close-circle" size={18} color={colors.tertiary} />
          </Pressable>
        ) : null}
      </View>

      {!submitted ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: BOTTOM_SPACE }}>
          {history.length ? (
            <>
              <SectionHeader
                title="Son axtarışlar"
                action={
                  <Pressable
                    onPress={() => {
                      setHistory([]);
                      writeJson(HISTORY_KEY, []);
                    }}
                  >
                    <Text style={styles.clear}>Təmizlə</Text>
                  </Pressable>
                }
              />
              {history.map((item) => (
                <Pressable key={item} onPress={() => run(item)} style={styles.suggestion}>
                  <Icon name="time-outline" size={16} color={colors.tertiary} />
                  <Text style={type.body}>{item}</Text>
                </Pressable>
              ))}
            </>
          ) : (
            <EmptyState icon="musical-notes-outline" title="Nə dinləmək istəyirsən?" body="Mahnı, sənətçi və ya albom adı yaz." />
          )}
        </ScrollView>
      ) : loading && !results ? (
        <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} />
      ) : results ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: BOTTOM_SPACE }}>
          {top ? (
            <>
              <SectionHeader title="Ən uyğun nəticə" />
              <Pressable
                onPress={() =>
                  top.type === "track"
                    ? void usePlayer.getState().playTrack(top.track)
                    : openCollection(top.collection)
                }
                style={({ pressed }) => [styles.top, pressed && { opacity: 0.8 }]}
              >
                <Artwork
                  uri={top.type === "track" ? top.track.artwork : top.collection.artwork}
                  size={92}
                  round={top.type === "collection" && top.collection.kind === "artist"}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={type.title} numberOfLines={2}>
                    {top.type === "track" ? top.track.title : top.collection.title}
                  </Text>
                  <Text style={type.subhead} numberOfLines={1}>
                    {top.type === "track"
                      ? ["Mahnı", artistLine(top.track.artists)].filter(Boolean).join(" · ")
                      : top.collection.kind === "artist"
                        ? "Sənətçi"
                        : top.collection.subtitle}
                  </Text>
                </View>
              </Pressable>
            </>
          ) : null}

          {results.songs.length ? <SectionHeader title="Mahnılar" /> : null}
          {results.songs.slice(0, 8).map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              onPress={() => {
                remember(query.trim());
                void usePlayer.getState().playTrack(track);
              }}
              onMore={() => openTrackMenu(track)}
            />
          ))}

          {(
            [
              ["Sənətçilər", results.artists],
              ["Albomlar", results.albums],
              ["Playlistlər", results.playlists],
            ] as const
          ).map(([title, cards]) =>
            cards.length ? (
              <View key={title}>
                <SectionHeader title={title} />
                <FlatList
                  horizontal
                  data={cards}
                  keyExtractor={(card) => card.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: space(4), gap: space(3) }}
                  renderItem={({ item }) => (
                    <CollectionTile card={item} width={140} onPress={() => openCollection(item)} />
                  )}
                />
              </View>
            ) : null,
          )}
        </ScrollView>
      ) : (
        <EmptyState icon="alert-circle-outline" title="Axtarış alınmadı" body="İnterneti yoxla və yenidən cəhd et." />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { paddingHorizontal: space(4), marginBottom: space(3) },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    marginHorizontal: space(4),
    paddingHorizontal: space(3),
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.elevated,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    paddingHorizontal: space(4),
    paddingVertical: space(3),
  },
  clear: { color: colors.accent, fontSize: 14, fontWeight: "600" },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(4),
    marginHorizontal: space(4),
    padding: space(4),
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
});
