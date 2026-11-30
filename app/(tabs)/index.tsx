import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { homeFeed, playlist, search } from "../../src/services/youtube";
import type { Shelf, Track } from "../../src/services/types";
import { useAsync } from "../../src/ui/useAsync";
import { BOTTOM_SPACE, ShelfRow } from "../../src/ui/Shelves";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { MixCover, MixTile, QuickGrid } from "../../src/ui/HomeTiles";
import { EmptyState, IconButton, SectionHeader } from "../../src/ui/components";
import { ProfileButton } from "../../src/ui/ProfileButton";
import { LikedCover, PlaylistCover } from "../../src/ui/PlaylistCover";
import { Artwork } from "../../src/ui/components";
import { useDesktop } from "../../src/ui/desktop/desktop";
import { DeskShelfMeasured, FilterChips, QuickGrid as DeskQuickGrid, type QuickItem } from "../../src/ui/desktop/Cards";
import { usePlaylists } from "../../src/store/playlists";
import { colors, space, type, screenBg } from "../../src/ui/theme";
import { useLibrary } from "../../src/store/library";
import { useMixes } from "../../src/store/mixes";
import { useForYou } from "../../src/store/forYou";
import { usePlayer } from "../../src/store/player";

// youtube music's global chart, the same list for everyone, updated weekly
const GLOBAL_CHART = "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i";
/** youtube music's shelf names, in the app's language */
const SHELF_TITLES: Record<string, string> = {
  "Quick picks": "Tez seçimlər",
  "All hits": "Böyük hitlər",
  "New releases": "Yeni çıxanlar",
  "New albums & singles": "Yeni albom və sinqllar",
  "New music videos": "Yeni kliplər",
  Trending: "Trenddə",
  "Recommended music videos": "Tövsiyə olunan kliplər",
};

/** coming back to the home tab after this long loads a fresh feed */
const STALE_MS = 10 * 60 * 1000;

const US_CHART = "PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI";
// youtube picks "new releases" and "quick picks" by the visitor's ip, not by region,
// so those shelves would be local: the home keeps only what's the same for everyone
const LOCAL_SHELVES = /quick picks|new releases|new albums|new music videos/i;

const chart = (id: string) =>
  playlist(id)
    .then((list) => list.tracks)
    .catch(() => [] as Track[]);

async function loadHome(): Promise<{ chart: Track[]; us: Track[]; shelves: Shelf[]; at: number }> {
  const [feed, global, us, lists] = await Promise.all([
    homeFeed().catch(() => [] as Shelf[]),
    chart(GLOBAL_CHART),
    chart(US_CHART),
    search(`top hits ${new Date().getFullYear()}`)
      .then((found) => found.playlists)
      .catch(() => []),
  ]);
  if (!feed.length && !global.length && !us.length) throw new Error("offline");
  const shelves = feed.filter((shelf) => !LOCAL_SHELVES.test(shelf.title));
  if (lists.length)
    shelves.unshift({ title: "Populyar playlistlər", items: lists.map((collection) => ({ type: "collection" as const, collection })) });
  return { chart: global, us, shelves, at: Date.now() };
}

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
  const desktop = useDesktop();
  const playlists = usePlaylists((state) => state.playlists);
  const [filter, setFilter] = useState<"all" | "songs" | "mixes">("all");
  const [pageW, setPageW] = useState(0);

  const forYou = useForYou((state) => state.tracks);

  useEffect(() => {
    void useMixes.getState().refresh();
    void useForYou.getState().refresh();
  }, []);

  // a fresh feed every time you come back (tab focus or app reopened) after a while
  const loadedAt = useRef(0);
  loadedAt.current = home.data?.at ?? loadedAt.current;
  const reloadIfStale = useCallback(() => {
    if (loadedAt.current && Date.now() - loadedAt.current > STALE_MS) {
      home.reload();
      void useMixes.getState().refresh();
      void useForYou.getState().refresh();
    }
  }, [home.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(reloadIfStale);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state === "active" && reloadIfStale());
    return () => sub.remove();
  }, [reloadIfStale]);

  // spotify's grid: what you played lately (nothing yet -> no grid)
  const quick = useMemo(() => (recent.length >= 2 ? uniqueTracks([...recent, ...liked]).slice(0, 6) : []), [recent, liked]);
  const play = (tracks: Track[], track: Track) =>
    void usePlayer.getState().playTracks(tracks, Math.max(0, tracks.findIndex((t) => t.id === track.id)), { radio: true });

  // pc: 2 rows x 4 compact tiles from what is yours: liked songs, playlists, mixes, recent songs
  const deskQuick = useMemo<QuickItem[]>(() => {
    const items: QuickItem[] = [];
    const playAll = (tracks: Track[]) => () => tracks.length && void usePlayer.getState().playTracks(tracks, 0, { radio: true });
    if (filter !== "mixes") {
      if (liked.length && filter === "all")
        items.push({ key: "liked", title: "Bəyənilən mahnılar", art: (n) => <LikedCover size={n} />, onPress: () => router.push("/list/liked"), onPlay: playAll(liked) });
      if (filter === "all")
        playlists.slice(0, 3).forEach((pl) =>
          items.push({ key: pl.id, title: pl.name, art: (n) => <PlaylistCover playlist={pl} size={n} />, onPress: () => router.push(`/playlist/${pl.id}`), onPlay: playAll(pl.tracks) }),
        );
    }
    if (filter !== "songs")
      mixes.slice(0, 4).forEach((mix) =>
        items.push({ key: mix.id, title: mix.title, art: (n) => <MixCover mix={mix} size={n} />, onPress: () => router.push(`/mix/${mix.id}`), onPlay: playAll(mix.tracks) }),
      );
    if (filter !== "mixes") {
      const pool = uniqueTracks([...recent, ...liked, ...forYou, ...(home.data?.chart ?? [])]);
      for (const track of pool) {
        if (items.length >= 8) break;
        items.push({ key: "t" + track.id, title: track.title, art: (n) => <Artwork uri={track.artwork} size={n} style={{ borderRadius: 0 }} />, onPress: () => play(pool, track), onPlay: () => play(pool, track) });
      }
    }
    return items.slice(0, 8);
  }, [filter, liked, playlists, mixes, recent, forYou, home.data?.chart]); // eslint-disable-line react-hooks/exhaustive-deps

  const ambient = nowPlaying?.artwork ?? quick[0]?.artwork ?? forYou[0]?.artwork ?? home.data?.chart[0]?.artwork;

  return (
    <View style={styles.root}>
      <View style={styles.ambient}>
        <AmbientBackground uri={ambient} dim={0.5} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingTop: desktop ? 16 : insets.top + space(2), paddingBottom: BOTTOM_SPACE }}
        refreshControl={
          <RefreshControl
            refreshing={home.loading && Boolean(home.data)}
            onRefresh={() => {
              home.reload();
              void useMixes.getState().refresh(true);
              void useForYou.getState().refresh(true);
            }}
            tintColor={colors.secondary}
          />
        }
      >
        {desktop ? (
          <View style={{ paddingHorizontal: 24 }} onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
            <FilterChips
              options={[
                ["all", "Hamısı"],
                ["songs", "Mahnılar"],
                ["mixes", "Mikslər"],
              ]}
              value={filter}
              onChange={setFilter}
            />
            {pageW > 0 && deskQuick.length ? (
              <View style={{ marginTop: 16 }}>
                <DeskQuickGrid items={deskQuick} width={pageW - 48} />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.header}>
            <ProfileButton size={34} />
          </View>
        )}

        {!desktop && quick.length ? <QuickGrid tracks={quick} onPlay={(track) => play(quick, track)} /> : null}

        {filter !== "mixes" && forYou.length ? (
          <ShelfRow shelf={{ title: "Sənin üçün", items: forYou.map((track) => ({ type: "track", track })) }} size={150} />
        ) : null}

        {desktop && filter !== "songs" && mixes.length ? (
          <DeskShelfMeasured
            title="Sənin mikslərin"
            items={mixes.map((mix) => ({
              key: mix.id,
              title: mix.title,
              subtitle: mix.subtitle,
              art: (n: number) => <MixCover mix={mix} size={n} />,
              onPress: () => router.push(`/mix/${mix.id}`),
              onPlay: () => void usePlayer.getState().playTracks(mix.tracks, 0, { radio: true }),
            }))}
          />
        ) : null}

        {!desktop && (mixes.length || mixesLoading) ? (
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
        ) : null}

        {filter !== "mixes" && recent.length ? (
          <ShelfRow shelf={{ title: "Son dinlədiklərin", items: recent.slice(0, 15).map((track) => ({ type: "track", track })) }} size={132} />
        ) : null}

        {filter !== "mixes" && home.data?.chart.length ? (
          <ShelfRow
            shelf={{ title: "Dünyada ən çox dinlənənlər", items: home.data.chart.slice(0, 30).map((track) => ({ type: "track", track })) }}
            size={140}
          />
        ) : null}

        {filter !== "mixes" && home.data?.us.length ? (
          <ShelfRow shelf={{ title: "ABŞ-da top 100", items: home.data.us.slice(0, 30).map((track) => ({ type: "track", track })) }} size={140} />
        ) : null}

        {filter !== "mixes" && home.data?.shelves.map((shelf, i) => <ShelfRow key={`${shelf.title}-${i}`} shelf={{ ...shelf, title: SHELF_TITLES[shelf.title] ?? shelf.title }} />)}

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
  root: { flex: 1, backgroundColor: screenBg },
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 520 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: space(4), paddingBottom: space(3) },
  row: { paddingHorizontal: space(4), gap: space(3) },
});
