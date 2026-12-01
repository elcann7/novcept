import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { playlist, search } from "../services/youtube";
import { MIN_RELEASES, loadLovedReleases } from "../services/lovedReleases";
import { withSquareArt } from "../services/squareArt";
import type { CollectionCard, Track } from "../services/types";
import { Artwork, SectionHeader } from "../ui/components";
import { LikedCover, PlaylistCover } from "../ui/PlaylistCover";
import { SquareArtwork } from "../ui/SquareArtwork";
import { BOTTOM_SPACE, openCollection } from "../ui/Shelves";
import { useCached } from "../ui/useCached";
import { colors, screenBg } from "../ui/theme";
import { enterItem } from "../ui/motion";
import { useLibrary } from "../store/library";
import { useMixes } from "../store/mixes";
import { useForYou } from "../store/forYou";
import { usePicks } from "../store/picks";
import { usePlaylists } from "../store/playlists";
import { usePlayer } from "../store/player";
import { topArtists, usePlaysVersion } from "../store/plays";
import { WaveHero } from "./WaveHero";
import { mixTitle } from "../services/mixes";
import { useT } from "../i18n";
import { HomeHeader, type HomeFilter } from "./HomeHeader";
import { QuickGrid, QuickGridSkeleton, quickCount, type QuickItem } from "./QuickGrid";
import {
  CollectionShelf,
  MixGrid,
  MixShelf,
  PlaylistShelf,
  MoodPills,
  QuickPicks,
  QuickPicksSkeleton,
  RankedList,
  RankedSkeleton,
  ShelfSkeleton,
  TrackShelf,
} from "./Sections";

// youtube music's global chart, the same list for everyone, updated weekly
const GLOBAL_CHART = "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i";
const CHART_SIZE = 50;
const RANKED_ROWS = 10;
const HOUR = 60 * 60 * 1000;

const loadChart = () => playlist(GLOBAL_CHART).then((list) => list.tracks.slice(0, CHART_SIZE));
const loadPopularPlaylists = () => search(`top hits ${new Date().getFullYear()}`).then((found) => found.playlists);

const unique = (tracks: Track[]) => {
  const seen = new Set<string>();
  return tracks.filter((track) => !seen.has(track.id) && seen.add(track.id));
};

/** a song's tile: its own square cover, plays the list it came from */
const songItem = (track: Track, play: (track: Track) => void): QuickItem => ({
  key: `t-${track.id}`,
  title: track.title,
  trackId: track.id,
  art: (size) => <SquareArtwork track={track} size={size} style={{ borderRadius: 0 }} />,
  onPress: () => play(track),
});

const playAll = (tracks: Track[], track: Track) => {
  const list = withSquareArt(tracks);
  void usePlayer.getState().playTracks(list, Math.max(0, tracks.findIndex((item) => item.id === track.id)), { radio: true });
};

export function PhoneHome() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<HomeFilter>("all");

  const recent = useLibrary((state) => state.recent);
  const liked = useLibrary((state) => state.liked);
  const artistPlays = useLibrary((state) => state.artistPlays);
  const mixes = useMixes((state) => state.mixes);
  const mixesLoading = useMixes((state) => state.loading);
  const forYou = useForYou((state) => state.tracks);
  const forYouLoading = useForYou((state) => state.loading);
  const playlists = usePlaylists((state) => state.playlists);
  const picks = usePicks((state) => state.picks);
  const onboarded = usePicks((state) => state.done);

  const chart = useCached("home.chart.v2", loadChart, 6 * HOUR);
  const releases = useCached<CollectionCard[]>("home.loved.v1", loadLovedReleases, 12 * HOUR);
  const popular = useCached<CollectionCard[]>("home.popular.v2", loadPopularPlaylists, 12 * HOUR);

  // nobody has told us anything yet: ask once (the profile menu can redo it later)
  const needsOnboarding = !onboarded && !recent.length && !liked.length && !Object.keys(artistPlays).length;
  useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding]);

  useEffect(() => {
    void useMixes.getState().refresh();
    void useForYou.getState().refresh();
  }, []);

  const refreshStale = useCallback(() => {
    void chart.refresh();
    void releases.refresh();
    void useMixes.getState().refresh();
    void useForYou.getState().refresh();
  }, [chart.refresh, releases.refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(refreshStale);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state === "active" && refreshStale());
    return () => sub.remove();
  }, [refreshStale]);

  const seeds = useMemo(() => picks.flatMap((pick) => (pick.seed ? [pick.seed] : [])), [picks]);

  // the Dalga card paints itself from the top taste artist's picture
  const playsVersion = usePlaysVersion((state) => state.version);
  const waveArt = useMemo(() => {
    void playsVersion;
    let top = "";
    try {
      top = topArtists("all", 1)[0]?.artwork ?? "";
    } catch {
      // no listening log yet
    }
    return top || picks[0]?.artwork || mixes[0]?.covers[0] || "";
  }, [playsVersion, picks, mixes]);
  const hasTaste = seeds.length > 0 || mixes.length > 0 || forYou.length > 0 || Object.keys(artistPlays).length > 0;

  // a new set of favourite artists asks for new releases again
  const lovedSignature = picks.map((pick) => pick.id).join("|");
  useEffect(() => {
    if (lovedSignature) void releases.refresh(true);
  }, [lovedSignature]); // eslint-disable-line react-hooks/exhaustive-deps

  // the top grid, in priority order: what you played, liked songs, mixes, playlists;
  // right after onboarding the picked artists' top songs fill it
  const quick = useMemo<QuickItem[]>(() => {
    const songs = unique([...recent.slice(0, 8), ...liked, ...seeds, ...forYou]);
    if (filter === "songs") return songs.slice(0, 8).map((track) => songItem(track, (t) => playAll(songs, t)));
    if (filter !== "all") return [];
    const items: QuickItem[] = [];
    recent.slice(0, 4).forEach((track) => items.push(songItem(track, (t) => playAll(songs, t))));
    if (liked.length)
      items.push({ key: "liked", title: t("lib.likedSongs"), art: (size) => <LikedCover size={size} />, onPress: () => router.push("/list/liked") });
    mixes.slice(0, 3).forEach((mix) =>
      items.push({
        key: mix.id,
        title: mixTitle(mix, t),
        art: (size) => <Artwork uri={mix.covers[0]} size={size} style={{ borderRadius: 0 }} />,
        onPress: () => router.push(`/mix/${mix.id}`),
      }),
    );
    playlists.slice(0, 2).forEach((pl) =>
      items.push({ key: pl.id, title: pl.name, art: (size) => <PlaylistCover playlist={pl} size={size} />, onPress: () => router.push(`/playlist/${pl.id}`) }),
    );
    for (const track of songs) items.push(songItem(track, (t) => playAll(songs, t)));
    const seen = new Set<string>();
    return items.filter((item) => !seen.has(item.key) && seen.add(item.key)).slice(0, 8);
  }, [filter, recent, liked, seeds, forYou, mixes, playlists, t]);

  const chartTracks = chart.data ?? [];
  const pickTracks = useMemo(() => forYou.slice(0, 24), [forYou]);
  const expectingPicks = forYouLoading || (seeds.length > 0 && !forYou.length) || (mixesLoading && !forYou.length);
  const expectingMixes = mixesLoading || (seeds.length > 0 && !mixes.length && forYouLoading);
  const showSongs = filter === "all" || filter === "songs";
  const showAll = filter === "all";

  if (needsOnboarding) return <View style={styles.root} />;

  const gridReady = quickCount(quick.length) > 0;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: BOTTOM_SPACE }}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              void chart.refresh(true);
              void releases.refresh(true);
              void popular.refresh(true);
              void useMixes.getState().refresh(true);
              void useForYou.getState().refresh(true);
            }}
            tintColor={colors.secondary}
          />
        }
      >
        <HomeHeader value={filter} onChange={setFilter} />

        {gridReady ? (
          <QuickGrid items={quick} />
        ) : filter !== "mixes" && filter !== "playlists" && expectingPicks ? (
          <QuickGridSkeleton />
        ) : null}

        {filter === "all" && hasTaste && waveArt ? <WaveHero art={waveArt} /> : null}

        {filter !== "playlists" && mixes.length ? (
          filter === "mixes" ? (
            <Animated.View entering={enterItem(1)}>
              <SectionHeader title={t("home.mixesForYou")} />
              <MixGrid mixes={mixes} />
            </Animated.View>
          ) : (
            <MixShelf title={t("home.mixesForYou")} mixes={mixes} />
          )
        ) : filter !== "playlists" && expectingMixes ? (
          <ShelfSkeleton title={t("home.mixesForYou")} />
        ) : null}

        {showSongs && pickTracks.length >= 4 ? (
          <QuickPicks title={t("home.recommended")} tracks={pickTracks} onPlay={(track) => playAll(pickTracks, track)} />
        ) : showSongs && expectingPicks ? (
          <QuickPicksSkeleton title={t("home.recommended")} />
        ) : null}

        {showSongs && recent.length ? (
          <TrackShelf title={t("home.recent")} tracks={recent.slice(0, 15)} onPlay={(track) => playAll(recent.slice(0, 15), track)} />
        ) : null}

        {showAll && (releases.data?.length ?? 0) >= MIN_RELEASES ? (
          <CollectionShelf title={t("home.newFromLoved")} cards={releases.data!} />
        ) : null}

        {filter === "playlists" ? (
          <>
            {playlists.length ? (
              <PlaylistShelf title={t("home.yourPlaylists")} playlists={playlists} />
            ) : null}
            {popular.data?.length ? (
              <CollectionShelf title={t("home.popularPlaylists")} cards={popular.data} />
            ) : popular.loading ? (
              <ShelfSkeleton title={t("home.popularPlaylists")} />
            ) : null}
          </>
        ) : null}

        {filter !== "songs" ? <MoodPills title={t("home.byMood")} /> : null}

        {showSongs ? (
          chartTracks.length ? (
            <RankedList
              title={t("home.top50")}
              tracks={chartTracks.slice(0, RANKED_ROWS)}
              onPlay={(track) => playAll(chartTracks, track)}
              onMore={() => openCollection({ kind: "playlist", id: GLOBAL_CHART, title: t("home.top50"), subtitle: "", artwork: "" })}
            />
          ) : chart.loading ? (
            <RankedSkeleton title={t("home.top50")} />
          ) : null
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
});
