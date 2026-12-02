import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, ScrollView, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { playlist, search } from "../services/youtube";
import { isCleanMusicTrack } from "../services/cleanFilter";
import type { Mix } from "../services/mixes";
import { artistLine, type Shelf, type Track } from "../services/types";
import { useAsync } from "../ui/useAsync";
import { shelfCards } from "../ui/Shelves";
import { MixCover } from "../ui/HomeTiles";
import { Artwork, EmptyState } from "../ui/components";
import { LikedCover, PlaylistCover } from "../ui/PlaylistCover";
import { Press } from "../ui/Press";
import { Text } from "../ui/Text";
import {
  DeskShelfMeasured,
  PAGE_PAD,
  QuickGrid as DeskQuickGrid,
  SectionTitle,
  type CardItem,
  type QuickItem,
} from "../ui/desktop/Cards";
import { Rise } from "../ui/desktop/deskKit";
import { usePageArtwork } from "../ui/desktop/desktop";
import { openPlaylistContextMenu, openTracksContextMenu } from "../ui/desktop/PlaylistContextMenu";
import { usePlaylists } from "../store/playlists";
import { colors, formatTime, screenBg, whiteAlpha } from "../ui/theme";
import { useLibrary } from "../store/library";
import { usePicks } from "../store/picks";
import { useMixes } from "../store/mixes";
import { useForYou } from "../store/forYou";
import { usePlayer } from "../store/player";
import { topArtists, usePlaysVersion } from "../store/plays";
import { DeskWaveHero } from "./DeskWaveHero";
import { mixSubtitle, mixTitle } from "../services/mixes";
import { useT } from "../i18n";

/** coming back to the home tab after this long loads a fresh feed */
const STALE_MS = 10 * 60 * 1000;

// Clean international charts & curated studio feeds (strictly filtered against Bollywood/regional/TikTok sped-up/ambient spam)
const US_TOP_SONGS = "PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI";

const isCleanTrack = (t: Track) => isCleanMusicTrack(t);

const chart = (id: string) =>
  playlist(id)
    .then((list) => list.tracks.filter(isCleanTrack))
    .catch(() => [] as Track[]);

const seedSearch = (q: string) =>
  search(q)
    .then((res) => res.songs.filter(isCleanTrack))
    .catch(() => [] as Track[]);

async function loadHome(): Promise<{
  us: Track[];
  indie: Track[];
  night: Track[];
  shelves: Shelf[];
  at: number;
}> {
  const [us, indieA, indieB, nightA, nightB, popLists] = await Promise.all([
    chart(US_TOP_SONGS),
    seedSearch("Tame Impala Arctic Monkeys"),
    seedSearch("The Strokes Men I Trust Frank Ocean"),
    seedSearch("The Weeknd Billie Eilish SZA"),
    seedSearch("Cigarettes After Sex The Marias Joji"),
    search("official indie pop hits playlist")
      .then((found) => found.playlists)
      .catch(() => []),
  ]);
  const indie = uniqueTracks([...indieA, ...indieB]);
  const night = uniqueTracks([...nightA, ...nightB]);
  if (!us.length && !indie.length && !night.length) throw new Error("offline");
  const shelves: Shelf[] = [];
  if (popLists.length) {
    shelves.push({
      title: "Popular playlists",
      items: popLists.map((collection) => ({ type: "collection" as const, collection })),
    });
  }
  return { us, indie, night, shelves, at: Date.now() };
}

const uniqueTracks = (tracks: Track[]) => {
  const seen = new Set<string>();
  return tracks.filter((track) => !seen.has(track.id) && seen.add(track.id));
};

const trackShelf = (title: string, tracks: Track[]): { title: string; items: CardItem[] } => ({
  title,
  items: shelfCards({ title, items: tracks.map((track) => ({ type: "track" as const, track })) }),
});

/** Builds 6 starter Editorial Duotone mixes when a fresh desktop user hasn't generated personal mixes yet */
function buildStarterMixes(us: Track[], indie: Track[], night: Track[]): Mix[] {
  const pool = uniqueTracks([...indie, ...night, ...us]);
  if (pool.length < 4) return [];
  const definitions: { id: string; title: string; tracks: Track[] }[] = [
    { id: "starter-1", title: "Daily Mix 1", tracks: uniqueTracks([...indie.slice(0, 8), ...night.slice(0, 4)]) },
    { id: "starter-2", title: "Daily Mix 2", tracks: uniqueTracks([...night.slice(0, 8), ...us.slice(0, 4)]) },
    { id: "starter-3", title: "Midnight Drive", tracks: uniqueTracks([...night.slice(2, 10), ...indie.slice(2, 6)]) },
    { id: "starter-4", title: "Top Hits Mix", tracks: uniqueTracks([...us.slice(0, 10), ...night.slice(0, 4)]) },
    { id: "starter-5", title: "Indie & Alt", tracks: uniqueTracks([...indie.slice(3, 12), ...us.slice(3, 6)]) },
    { id: "starter-6", title: "After Hours", tracks: uniqueTracks([...us.slice(5, 12), ...indie.slice(1, 6)]) },
  ];
  return definitions
    .filter((d) => d.tracks.length > 0)
    .map((d, idx) => ({
      id: d.id,
      kind: "artist" as const,
      title: d.title,
      subtitle: d.tracks
        .slice(0, 3)
        .map((tr) => tr.artists[0]?.name)
        .filter(Boolean)
        .join(", "),
      covers: d.tracks.slice(0, 4).map((tr) => tr.artwork).filter(Boolean),
      tracks: d.tracks,
      index: idx + 1,
    })) as Mix[];
}

export function DesktopHome() {
  const t = useT();
  const home = useAsync(loadHome, []);
  const recent = useLibrary((state) => state.recent);
  const liked = useLibrary((state) => state.liked);
  const mixes = useMixes((state) => state.mixes);
  const playlists = usePlaylists((state) => state.playlists);
  const forYou = useForYou((state) => state.tracks);
  const [pageW, setPageW] = useState(0);

  const artistPlays = useLibrary((state) => state.artistPlays);
  const onboarded = usePicks((state) => state.done);
  const needsOnboarding = !onboarded && !recent.length && !liked.length && !Object.keys(artistPlays).length;

  useEffect(() => {
    void useMixes.getState().refresh();
    void useForYou.getState().refresh();
  }, []);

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
    void usePlayer.getState().playTracks(tracks, Math.max(0, tracks.findIndex((x) => x.id === track.id)), { radio: true });

  const displayMixes = useMemo(() => {
    if (mixes.length) return mixes;
    return buildStarterMixes(home.data?.us ?? [], home.data?.indie ?? [], home.data?.night ?? []);
  }, [mixes, home.data]);

  // 2x3 compact quick-resume tiles: user's own recent/liked/playlists first, then clean international tracks
  const quick = useMemo<QuickItem[]>(() => {
    const items: QuickItem[] = [];
    const playAll = (tracks: Track[]) => () => tracks.length && void usePlayer.getState().playTracks(tracks, 0, { radio: true });
    if (liked.length)
      items.push({
        key: "liked",
        title: t("lib.likedSongs"),
        art: (n) => <LikedCover size={n} />,
        onPress: () => router.push("/list/liked"),
        onPlay: playAll(liked),
        onContextMenu: (e) => openTracksContextMenu(e, { title: t("lib.likedSongs"), tracks: liked, onOpen: () => router.push("/list/liked") }),
      });
    playlists.slice(0, 2).forEach((pl) =>
      items.push({
        key: pl.id,
        title: pl.name,
        art: (n) => <PlaylistCover playlist={pl} size={n} />,
        onPress: () => router.push(`/playlist/${pl.id}`),
        onPlay: playAll(pl.tracks),
        onContextMenu: (e) => openPlaylistContextMenu(e, pl),
      }),
    );
    const pool = uniqueTracks([
      ...recent.filter(isCleanTrack),
      ...liked.filter(isCleanTrack),
      ...forYou.filter(isCleanTrack),
      ...(home.data?.indie ?? []),
      ...(home.data?.night ?? []),
      ...(home.data?.us ?? []),
    ]);
    for (const track of pool) {
      if (items.length >= 6) break;
      items.push({
        key: "t" + track.id,
        title: track.title,
        art: (n) => <Artwork uri={track.artwork} size={n} style={{ borderRadius: 0 }} />,
        onPress: () => play(pool, track),
        onPlay: () => play(pool, track),
      });
    }
    return items.slice(0, 6);
  }, [liked, playlists, recent, forYou, home.data, t]); // eslint-disable-line react-hooks/exhaustive-deps

  const playsVersion = usePlaysVersion((state) => state.version);
  const heroArt = useMemo(() => {
    void playsVersion;
    let top = "";
    try {
      top = topArtists("all", 1)[0]?.artwork ?? "";
    } catch {
      // no listening log yet
    }
    return (
      top ||
      displayMixes[0]?.covers?.[0] ||
      forYou[0]?.artwork ||
      recent[0]?.artwork ||
      home.data?.indie[0]?.artwork ||
      home.data?.us[0]?.artwork ||
      ""
    );
  }, [playsVersion, displayMixes, forYou, recent, home.data]);

  usePageArtwork(heroArt);

  const shelves: { key: string; title: string; items: CardItem[] }[] = [];
  if (displayMixes.length) {
    shelves.push({
      key: "mixes",
      title: t("home.yourMixes"),
      items: displayMixes.map((mix) => ({
        key: mix.id,
        title: mix.id.startsWith("starter-") ? mix.title : mixTitle(mix, t),
        subtitle: mix.id.startsWith("starter-") ? mix.subtitle : mixSubtitle(mix, t),
        art: (n: number) => <MixCover mix={mix} size={n} />,
        onPress: () => {
          if (mix.id.startsWith("starter-")) void usePlayer.getState().playTracks(mix.tracks, 0, { radio: true });
          else router.push(`/mix/${mix.id}`);
        },
        onPlay: () => void usePlayer.getState().playTracks(mix.tracks, 0, { radio: true }),
        onContextMenu: (e: any) =>
          openTracksContextMenu(e, {
            title: mix.id.startsWith("starter-") ? mix.title : mixTitle(mix, t),
            tracks: mix.tracks,
            onOpen: mix.id.startsWith("starter-") ? undefined : () => router.push(`/mix/${mix.id}`),
          }),
      })),
    });
  }
  const cleanRecent = recent.filter(isCleanTrack);
  if (forYou.length) shelves.push({ key: "foryou", ...trackShelf(t("home.forYou"), forYou.filter(isCleanTrack)) });
  if (cleanRecent.length) shelves.push({ key: "recent", ...trackShelf(t("home.recent"), cleanRecent.slice(0, 15)) });
  if (home.data?.us.length) shelves.push({ key: "us", ...trackShelf("Top Charts", home.data.us.slice(0, 24)) });
  if (home.data?.indie.length) shelves.push({ key: "indie", ...trackShelf("Indie & Alternative", home.data.indie.slice(0, 18)) });
  if (home.data?.night.length) shelves.push({ key: "night", ...trackShelf("Late Night Essentials", home.data.night.slice(0, 18)) });
  home.data?.shelves.forEach((shelf, i) => {
    shelves.push({ key: `${shelf.title}-${i}`, title: shelf.title, items: shelfCards(shelf) });
  });

  const seedTracks = useMemo(
    () =>
      uniqueTracks([
        ...recent.filter(isCleanTrack),
        ...liked.filter(isCleanTrack),
        ...forYou.filter(isCleanTrack),
        ...(home.data?.indie ?? []),
        ...(home.data?.night ?? []),
        ...(home.data?.us ?? []),
      ]).slice(0, 6),
    [recent, liked, forYou, home.data],
  );

  // High-density 3-column Quick Picks strip (9 clean songs visible at once, zero clutter)
  const quickPicks = useMemo(
    () =>
      uniqueTracks([
        ...forYou.filter(isCleanTrack),
        ...(home.data?.indie ?? []),
        ...(home.data?.night ?? []),
        ...(home.data?.us ?? []),
      ]).slice(0, 9),
    [forYou, home.data],
  );

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingTop: 6, paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
        <View onLayout={(e) => setPageW(e.nativeEvent.layout.width)}>
          {pageW > 0 ? <DeskWaveHero art={heroArt} seedTracks={seedTracks} showPersonalize={needsOnboarding} /> : null}

          {/* First shelf: Your Mixes (Editorial Duotone) directly below Full-Width Hero */}
          {shelves.slice(0, 1).map((shelf) => (
            <DeskShelfMeasured key={shelf.key} title={shelf.title} items={shelf.items} index={1} />
          ))}

          {/* High-density 3-column Quick Picks track grid */}
          {pageW > 0 && quickPicks.length >= 6 ? (
            <Rise index={2} style={{ marginTop: 32, paddingHorizontal: PAGE_PAD }}>
              <SectionTitle title="Quick picks" />
              <View style={styles.pickGrid}>
                {quickPicks.map((tr) => (
                  <Press
                    key={tr.id}
                    onPress={() => play(quickPicks, tr)}
                    scale="row"
                    baseColor="transparent"
                    hoverColor={whiteAlpha(0.08)}
                    style={[styles.pickRow, { width: pageW >= 1040 ? "31.8%" : "48.2%" }]}
                  >
                    <Artwork uri={tr.artwork} size={46} style={{ borderRadius: 7 }} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.pickTitle} numberOfLines={1}>
                        {tr.title}
                      </Text>
                      <Text style={styles.pickArtist} numberOfLines={1}>
                        {artistLine(tr.artists)}
                      </Text>
                    </View>
                    {tr.durationMs > 0 ? (
                      <Text style={styles.pickDur}>{formatTime(tr.durationMs / 1000)}</Text>
                    ) : null}
                  </Press>
                ))}
              </View>
            </Rise>
          ) : null}

          {/* Quick Resume 2-row grid */}
          {pageW > 0 && quick.length ? (
            <Rise index={3} style={{ marginTop: 28, paddingHorizontal: PAGE_PAD }}>
              <SectionTitle title="Jump back in" />
              <DeskQuickGrid items={quick} width={pageW - PAGE_PAD * 2} />
            </Rise>
          ) : null}

          {/* Remaining shelves: For You, Recent, Top Charts, Indie, Late Night */}
          {shelves.slice(1).map((shelf, i) => (
            <DeskShelfMeasured key={shelf.key} title={shelf.title} items={shelf.items} index={i + 4} />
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
  pickGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  pickTitle: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  pickArtist: { fontSize: 12, color: colors.secondary, marginTop: 2 },
  pickDur: { fontSize: 11.5, color: colors.tertiary, fontVariant: ["tabular-nums"] },
});
