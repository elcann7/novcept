import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { homeFeed, playlist, search } from "../services/youtube";
import type { Shelf, Track } from "../services/types";
import { useAsync } from "../ui/useAsync";
import { shelfCards } from "../ui/Shelves";
import { MixCover } from "../ui/HomeTiles";
import { Artwork, EmptyState } from "../ui/components";
import { LikedCover, PlaylistCover } from "../ui/PlaylistCover";
import { Press } from "../ui/Press";
import {
  DeskShelfMeasured,
  FilterChips,
  PAGE_PAD,
  QuickGrid as DeskQuickGrid,
  type CardItem,
  type QuickItem,
} from "../ui/desktop/Cards";
import { Rise } from "../ui/desktop/deskKit";
import { usePageArtwork } from "../ui/desktop/desktop";
import { usePlaylists } from "../store/playlists";
import { colors, screenBg } from "../ui/theme";
import { useLibrary } from "../store/library";
import { usePicks } from "../store/picks";
import { useMixes } from "../store/mixes";
import { useForYou } from "../store/forYou";
import { usePlayer } from "../store/player";
import { topArtists, usePlaysVersion } from "../store/plays";
import { DeskWaveHero } from "./DeskWaveHero";
import { mixSubtitle, mixTitle } from "../services/mixes";
import { useT, type Key } from "../i18n";

// youtube music's global chart, the same list for everyone, updated weekly
const GLOBAL_CHART = "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i";
/** youtube music's shelf names (English, as it sends them) -> dictionary keys, so they show in the app's language */
const SHELF_TITLES: Record<string, Key> = {
  "Quick picks": "shelf.quickPicks",
  "All hits": "shelf.allHits",
  "New releases": "shelf.newReleases",
  "New albums & singles": "shelf.newAlbums",
  "New music videos": "shelf.newVideos",
  Trending: "shelf.trending",
  "Recommended music videos": "shelf.recommendedVideos",
  "Popular playlists": "home.popularPlaylists",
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
    shelves.unshift({ title: "Popular playlists", items: lists.map((collection) => ({ type: "collection" as const, collection })) });
  return { chart: global, us, shelves, at: Date.now() };
}

const uniqueTracks = (tracks: Track[]) => {
  const seen = new Set<string>();
  return tracks.filter((track) => !seen.has(track.id) && seen.add(track.id));
};

const trackShelf = (title: string, tracks: Track[]): { title: string; items: CardItem[] } => ({
  title,
  items: shelfCards({ title, items: tracks.map((track) => ({ type: "track" as const, track })) }),
});

export function DesktopHome() {
  const t = useT();
  const home = useAsync(loadHome, []);
  const recent = useLibrary((state) => state.recent);
  const liked = useLibrary((state) => state.liked);
  const mixes = useMixes((state) => state.mixes);
  const playlists = usePlaylists((state) => state.playlists);
  const forYou = useForYou((state) => state.tracks);
  const [filter, setFilter] = useState<"all" | "songs" | "mixes">("all");
  const [pageW, setPageW] = useState(0);

  // a new listener: ask who they listen to first, as the phone does (mixes and ripple come from it)
  const artistPlays = useLibrary((state) => state.artistPlays);
  const onboarded = usePicks((state) => state.done);
  const needsOnboarding = !onboarded && !recent.length && !liked.length && !Object.keys(artistPlays).length;
  useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding]);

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

  const play = (tracks: Track[], track: Track) =>
    void usePlayer.getState().playTracks(tracks, Math.max(0, tracks.findIndex((t) => t.id === track.id)), { radio: true });

  // 2 rows of compact tiles from what is yours: liked songs, playlists, mixes, recent songs
  const quick = useMemo<QuickItem[]>(() => {
    const items: QuickItem[] = [];
    const playAll = (tracks: Track[]) => () => tracks.length && void usePlayer.getState().playTracks(tracks, 0, { radio: true });
    if (filter !== "mixes") {
      if (liked.length && filter === "all")
        items.push({ key: "liked", title: t("lib.likedSongs"), art: (n) => <LikedCover size={n} />, onPress: () => router.push("/list/liked"), onPlay: playAll(liked) });
      if (filter === "all")
        playlists.slice(0, 3).forEach((pl) =>
          items.push({ key: pl.id, title: pl.name, art: (n) => <PlaylistCover playlist={pl} size={n} />, onPress: () => router.push(`/playlist/${pl.id}`), onPlay: playAll(pl.tracks) }),
        );
    }
    if (filter !== "songs")
      mixes.slice(0, 4).forEach((mix) =>
        items.push({ key: mix.id, title: mixTitle(mix, t), art: (n) => <MixCover mix={mix} size={n} />, onPress: () => router.push(`/mix/${mix.id}`), onPlay: playAll(mix.tracks) }),
      );
    if (filter !== "mixes") {
      const pool = uniqueTracks([...recent, ...liked, ...forYou, ...(home.data?.chart ?? [])]);
      for (const track of pool) {
        if (items.length >= 6) break;
        items.push({ key: "t" + track.id, title: track.title, art: (n) => <Artwork uri={track.artwork} size={n} style={{ borderRadius: 0 }} />, onPress: () => play(pool, track), onPlay: () => play(pool, track) });
      }
    }
    return items.slice(0, 6);
  }, [filter, liked, playlists, mixes, recent, forYou, home.data?.chart, t]); // eslint-disable-line react-hooks/exhaustive-deps

  // the Dalğa hero paints itself from the top taste artist's picture
  const playsVersion = usePlaysVersion((state) => state.version);
  const waveArt = useMemo(() => {
    void playsVersion;
    let top = "";
    try {
      top = topArtists("all", 1)[0]?.artwork ?? "";
    } catch {
      // no listening log yet
    }
    return top || mixes[0]?.covers[0] || forYou[0]?.artwork || recent[0]?.artwork || "";
  }, [playsVersion, mixes, forYou, recent]);

  // the hero never stands empty: taste artist, then a mix, then what was played, then the chart
  const heroArt = waveArt || mixes[0]?.covers?.[0] || recent[0]?.artwork || liked[0]?.artwork || home.data?.chart[0]?.artwork || "";

  // while nothing plays the window glows faintly with the taste picture
  usePageArtwork(heroArt);

  // the shelves, in order; each gets a staggered first appearance
  const shelves: { key: string; title: string; items: CardItem[] }[] = [];
  if (filter !== "mixes" && forYou.length) shelves.push({ key: "foryou", ...trackShelf(t("home.forYou"), forYou) });
  if (filter !== "songs" && mixes.length)
    shelves.push({
      key: "mixes",
      title: t("home.yourMixes"),
      items: mixes.map((mix) => ({
        key: mix.id,
        title: mixTitle(mix, t),
        subtitle: mixSubtitle(mix, t),
        art: (n: number) => <MixCover mix={mix} size={n} />,
        onPress: () => router.push(`/mix/${mix.id}`),
        onPlay: () => void usePlayer.getState().playTracks(mix.tracks, 0, { radio: true }),
      })),
    });
  if (filter !== "mixes") {
    if (recent.length) shelves.push({ key: "recent", ...trackShelf(t("home.recent"), recent.slice(0, 15)) });
    if (home.data?.chart.length) shelves.push({ key: "chart", ...trackShelf(t("home.worldChart"), home.data.chart.slice(0, 30)) });
    if (home.data?.us.length) shelves.push({ key: "us", ...trackShelf(t("home.usChart"), home.data.us.slice(0, 30)) });
    home.data?.shelves.forEach((shelf, i) => {
      const title = SHELF_TITLES[shelf.title] ? t(SHELF_TITLES[shelf.title]!) : shelf.title;
      shelves.push({ key: `${shelf.title}-${i}`, title, items: shelfCards({ ...shelf, title }) });
    });
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
          <View style={styles.chips}>
            <FilterChips
              options={[
                ["all", t("common.all")],
                ["songs", t("common.songsTitle")],
                ["mixes", t("common.mixes")],
              ]}
              value={filter}
              onChange={setFilter}
            />
          </View>

          {pageW > 0 && filter === "all" ? <DeskWaveHero art={heroArt} width={pageW} /> : null}

          {pageW > 0 && quick.length ? (
            <Rise index={1} style={{ marginTop: 32, paddingHorizontal: PAGE_PAD }}>
              <DeskQuickGrid items={quick} width={pageW - PAGE_PAD * 2} />
            </Rise>
          ) : null}

          {shelves.map((shelf, i) => (
            <DeskShelfMeasured key={shelf.key} title={shelf.title} items={shelf.items} index={i + 2} />
          ))}
        </View>

        {home.loading && !home.data ? <ActivityIndicator style={{ marginTop: 64 }} color={colors.secondary} /> : null}
        {home.error ? (
          <Press onPress={home.reload} scale="row">
            <EmptyState icon="cloud-offline-outline" title={t("home.loadFailed")} body={t("home.loadFailedBody")} />
          </Press>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  chips: { paddingHorizontal: PAGE_PAD, paddingBottom: 16 },
});
