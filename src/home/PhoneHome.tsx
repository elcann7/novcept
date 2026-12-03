import { useCallback, useEffect, useMemo } from "react";
import { AppState, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { playlist } from "../services/youtube";
import { withSquareArt } from "../services/squareArt";
import type { Track } from "../services/types";
import { BOTTOM_SPACE, openCollection } from "../ui/Shelves";
import { useCached } from "../ui/useCached";
import { colors, screenBg } from "../ui/theme";
import { useLibrary } from "../store/library";
import { useMixes } from "../store/mixes";
import { useForYou } from "../store/forYou";
import { usePicks } from "../store/picks";
import { usePlayer } from "../store/player";
import { topArtists, usePlaysVersion } from "../store/plays";
import { WaveHero } from "./WaveHero";
import { UpNextCard } from "./UpNextCard";
import { useT } from "../i18n";
import { HomeHeader } from "./HomeHeader";
import { MixShelf, QuickPicksSkeleton, RankedList, RankedSkeleton, ShelfSkeleton, TrackShelf } from "./Sections";

// youtube music's global chart, the same list for everyone, updated weekly
const GLOBAL_CHART = "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i";
const CHART_SIZE = 50;
const RANKED_ROWS = 10;
const HOUR = 60 * 60 * 1000;

const loadChart = () => playlist(GLOBAL_CHART).then((list) => list.tracks.slice(0, CHART_SIZE));

const playAll = (tracks: Track[], track: Track) => {
  const list = withSquareArt(tracks);
  void usePlayer.getState().playTracks(list, Math.max(0, tracks.findIndex((item) => item.id === track.id)), { radio: true });
};

/**
 * Home, section for section like Novcept-PC's HomeScreen:
 * Your Wave hero, Up Next / Recently Played card, Your Mixes, Recommended, Top Charts.
 */
export function PhoneHome() {
  const t = useT();
  const insets = useSafeAreaInsets();

  const recent = useLibrary((state) => state.recent);
  const liked = useLibrary((state) => state.liked);
  const artistPlays = useLibrary((state) => state.artistPlays);
  const mixes = useMixes((state) => state.mixes);
  const mixesLoading = useMixes((state) => state.loading);
  const forYou = useForYou((state) => state.tracks);
  const forYouLoading = useForYou((state) => state.loading);
  const picks = usePicks((state) => state.picks);
  const onboarded = usePicks((state) => state.done);

  const chart = useCached("home.chart.v2", loadChart, 6 * HOUR);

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
    void useMixes.getState().refresh();
    void useForYou.getState().refresh();
  }, [chart.refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useFocusEffect(refreshStale);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => state === "active" && refreshStale());
    return () => sub.remove();
  }, [refreshStale]);

  const seeds = useMemo(() => picks.flatMap((pick) => (pick.seed ? [pick.seed] : [])), [picks]);

  // the Wave card tints itself from the top taste artist's picture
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

  const chartTracks = chart.data ?? [];
  const pickTracks = useMemo(() => forYou.slice(0, 24), [forYou]);
  const expectingPicks = forYouLoading || (seeds.length > 0 && !forYou.length) || (mixesLoading && !forYou.length);
  const expectingMixes = mixesLoading || (seeds.length > 0 && !mixes.length && forYouLoading);

  if (needsOnboarding) return <View style={styles.root} />;

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: BOTTOM_SPACE }}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              void chart.refresh(true);
              void useMixes.getState().refresh(true);
              void useForYou.getState().refresh(true);
            }}
            tintColor={colors.secondary}
          />
        }
      >
        <HomeHeader />

        <WaveHero art={waveArt} />
        <UpNextCard />

        {mixes.length ? (
          <MixShelf title="Your Mixes" subtitle="Updated from your taste and favorite artists" mixes={mixes} />
        ) : expectingMixes ? (
          <ShelfSkeleton title="Your Mixes" />
        ) : null}

        {pickTracks.length >= 4 ? (
          <TrackShelf
            title={t("home.recommended")}
            subtitle="Start a radio session from a single song"
            tracks={pickTracks}
            onPlay={(track) => playAll(pickTracks, track)}
            action="Play all"
            onAction={() => playAll(pickTracks, pickTracks[0]!)}
          />
        ) : expectingPicks ? (
          <QuickPicksSkeleton title={t("home.recommended")} />
        ) : null}

        {chartTracks.length ? (
          <RankedList
            title="Top Charts"
            tracks={chartTracks.slice(0, RANKED_ROWS)}
            onPlay={(track) => playAll(chartTracks, track)}
            onMore={() => openCollection({ kind: "playlist", id: GLOBAL_CHART, title: t("home.top50"), subtitle: "", artwork: "" })}
          />
        ) : chart.loading ? (
          <RankedSkeleton title="Top Charts" />
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
});
