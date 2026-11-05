import { useCallback, useEffect, useMemo, useRef } from "react";
import { AppState } from "react-native";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { explore, homeFeed, playlist } from "../../src/services/youtube";
import { mixProgress } from "../../src/services/mixes";
import type { Shelf, Track } from "../../src/services/types";
import { useAsync } from "../../src/ui/useAsync";
import { BOTTOM_SPACE, ShelfRow } from "../../src/ui/Shelves";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { MixTile, QuickGrid } from "../../src/ui/HomeTiles";
import { EmptyState, IconButton, SectionHeader } from "../../src/ui/components";
import { ProfileButton } from "../../src/ui/ProfileButton";
import { colors, space, type } from "../../src/ui/theme";
import { useLibrary } from "../../src/store/library";
import { useMixes } from "../../src/store/mixes";
import { usePlayer } from "../../src/store/player";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Gecən xeyir";
  if (hour < 12) return "Sabahın xeyir";
  if (hour < 18) return "Günortan xeyir";
  return "Axşamın xeyir";
}

// youtube music's global chart, the same list for everyone, updated weekly
const GLOBAL_CHART = "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i";
/** youtube music's shelf names, in the app's language */
const SHELF_TITLES: Record<string, string> = {
  "Quick picks": "Tez seçimlər",
  "New releases": "Yeni çıxanlar",
  "New albums & singles": "Yeni albom və sinqllar",
  "New music videos": "Yeni kliplər",
  Trending: "Trenddə",
  "Recommended music videos": "Tövsiyə olunan kliplər",
};

/** coming back to the home tab after this long loads a fresh feed */
const STALE_MS = 10 * 60 * 1000;

async function loadHome(): Promise<{ chart: Track[]; shelves: Shelf[]; at: number }> {
  const [feed, more, chart] = await Promise.all([
    homeFeed().catch(() => [] as Shelf[]),
    explore().catch(() => [] as Shelf[]),
    playlist(GLOBAL_CHART)
      .then((list) => list.tracks)
      .catch(() => [] as Track[]),
  ]);
  if (!feed.length && !more.length && !chart.length) throw new Error("offline");
  return { chart, shelves: [...feed, ...more], at: Date.now() };
}

const shuffled = <T,>(items: T[]) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
};

const uniqueTracks = (tracks: Track[]) => {
  const seen = new Set<string>();
  return tracks.filter((track) => !seen.has(track.id) && seen.add(track.id));
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const home = useAsync(loadHome, []);
  const recent = useLibrary((state) => state.recent);
  const liked = useLibrary((state) => state.liked);
  const mixes = useMixes((state) => state.mixes);
  const mixesLoading = useMixes((state) => state.loading);
  const nowPlaying = usePlayer((state) => state.queue[state.index]);

  const plays = useLibrary((state) => state.artistPlays);

  useEffect(() => {
    void useMixes.getState().refresh();
  }, []);

  // a fresh feed every time you come back (tab focus or app reopened) after a while
  const loadedAt = useRef(0);
  loadedAt.current = home.data?.at ?? loadedAt.current;
  const reloadIfStale = useCallback(() => {
    if (loadedAt.current && Date.now() - loadedAt.current > STALE_MS) {
      home.reload();
      void useMixes.getState().refresh();
    }
  }, [home.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(reloadIfStale);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state === "active" && reloadIfStale());
    return () => sub.remove();
  }, [reloadIfStale]);

  // your own songs first; until there are enough, a different handful of youtube's
  // "quick picks" (or the chart) on every load
  const quick = useMemo(() => {
    const picks = home.data?.shelves.find((shelf) => /quick picks/i.test(shelf.title));
    const pool = picks
      ? picks.items.flatMap((item) => (item.type === "track" ? [item.track] : []))
      : (home.data?.chart ?? []).slice(0, 30);
    return uniqueTracks([...recent.slice(0, 4), ...liked.slice(0, 4), ...shuffled(pool)]).slice(0, 6);
  }, [recent, liked, home.data]);
  const ambient = nowPlaying?.artwork ?? quick[0]?.artwork ?? mixes[0]?.covers[0];
  const play = (tracks: Track[], track: Track) =>
    void usePlayer.getState().playTracks(tracks, Math.max(0, tracks.findIndex((t) => t.id === track.id)), { radio: true });

  return (
    <View style={styles.root}>
      <View style={styles.ambient}>
        <AmbientBackground uri={ambient} dim={0.5} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + space(2), paddingBottom: BOTTOM_SPACE }}
        refreshControl={
          <RefreshControl
            refreshing={home.loading && Boolean(home.data)}
            onRefresh={() => {
              home.reload();
              void useMixes.getState().refresh(true);
            }}
            tintColor={colors.secondary}
          />
        }
      >
        <View style={styles.header}>
          <View style={{ marginBottom: 4 }}>
            <ProfileButton size={36} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.overline}>{greeting()}</Text>
            <Text style={type.largeTitle}>Dinlə</Text>
          </View>
        </View>

        {quick.length ? <QuickGrid tracks={quick} onPlay={(track) => play(quick, track)} /> : null}

        {mixes.length || mixesLoading ? (
          <View>
            <SectionHeader title="Sənin mikslərin" />
            {mixes.length ? (
              <FlatList
                horizontal
                data={mixes}
                keyExtractor={(mix) => mix.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
                renderItem={({ item }) => <MixTile mix={item} onPress={() => router.push(`/mix/${item.id}`)} />}
              />
            ) : (
              <ActivityIndicator color={colors.secondary} style={{ marginVertical: space(8) }} />
            )}
          </View>
        ) : (
          <View style={styles.hint}>
            <Text style={styles.hintTitle}>Sənin mikslərin</Text>
            <Text style={styles.hintBody}>Dinlədikcə ən çox qulaq asdığın sənətçilərdən sənə özəl mikslər burada yaranacaq.</Text>
            <View style={styles.hintTrack}>
              <View style={[styles.hintFill, { width: `${Math.max(4, mixProgress(plays) * 100)}%` }]} />
            </View>
          </View>
        )}

        {recent.length ? (
          <ShelfRow shelf={{ title: "Son dinlədiklərin", items: recent.slice(0, 15).map((track) => ({ type: "track", track })) }} size={132} />
        ) : null}

        {home.data?.chart.length ? (
          <ShelfRow
            shelf={{ title: "Dünyada ən çox dinlənənlər", items: home.data.chart.slice(0, 30).map((track) => ({ type: "track", track })) }}
            size={140}
          />
        ) : null}

        {home.data?.shelves.map((shelf, i) => <ShelfRow key={`${shelf.title}-${i}`} shelf={{ ...shelf, title: SHELF_TITLES[shelf.title] ?? shelf.title }} />)}

        {home.loading && !home.data ? <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} /> : null}
        {home.error ? (
          <Pressable onPress={home.reload}>
            <EmptyState icon="cloud-offline-outline" title="Yüklənmədi" body="İnternetini yoxla və toxun ki, yenidən cəhd edim." />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 520 },
  header: { flexDirection: "row", alignItems: "flex-end", gap: space(3), paddingHorizontal: space(4) },
  overline: { color: "rgba(255,255,255,0.75)", fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  row: { paddingHorizontal: space(4), gap: space(3) },
  hint: { marginHorizontal: space(4), marginTop: space(7), padding: space(4), borderRadius: 14, backgroundColor: "rgba(255,255,255,0.06)", gap: space(1.5) },
  hintTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  hintBody: { color: colors.secondary, fontSize: 14, lineHeight: 19 },
  hintTrack: { height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.1)", marginTop: space(2), overflow: "hidden" },
  hintFill: { height: 3, backgroundColor: colors.text },
});
