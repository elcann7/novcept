import { useMemo } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../../../src/ui/Text";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { album, artist, playlist } from "../../../src/services/youtube";
import type { Collection, CollectionKind } from "../../../src/services/types";
import { useAsync } from "../../../src/ui/useAsync";
import { Artwork, EmptyState, Icon, IconButton, TrackRow } from "../../../src/ui/components";
import { BOTTOM_SPACE, ShelfRow } from "../../../src/ui/Shelves";
import { MiniPlayer } from "../../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../../src/ui/TrackMenu";
import { colors, radius, space, type, blackAlpha, fontSize, bgAlpha, screenBg } from "../../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../../src/ui/desktop/Cards";
import { usePlayer } from "../../../src/store/player";
import { useLibrary } from "../../../src/store/library";

const loaders: Record<CollectionKind, (id: string) => Promise<Collection>> = { album, playlist, artist };

function DownloadAllButton({ data }: { data: Collection }) {
  const downloads = useLibrary((s) => s.downloads);
  const downloading = useLibrary((s) => s.downloading);
  const total = data.tracks.length;
  const done = data.tracks.filter((track) => downloads[track.id]).length;
  const busy = data.tracks.some((track) => downloading[track.id]);
  const all = total > 0 && done === total;
  return (
    <Pressable
      disabled={all || busy}
      onPress={() => void useLibrary.getState().downloadAll(data.tracks)}
      style={styles.round}
    >
      {busy ? (
        <Text style={styles.progress}>
          {done}/{total}
        </Text>
      ) : (
        <Icon name={all ? "arrow-down-circle" : "arrow-down-circle-outline"} size={24} color={all ? colors.secondary : colors.text} />
      )}
    </Pressable>
  );
}

export default function CollectionScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: CollectionKind; id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const decoded = decodeURIComponent(id ?? "");
  const state = useAsync(() => loaders[kind](decoded), [kind, decoded]);
  const data = state.data;
  const isArtist = kind === "artist";
  const desktop = useDesktop();
  usePageArtwork(desktop ? data?.artwork : undefined);

  const play = (index: number, shuffle = false) => {
    if (!data?.tracks.length) return;
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(data.tracks, index, { radio: true });
  };

  const header = useMemo(() => {
    if (!data) return null;
    if (desktop)
      return (
        <View>
          <DeskPageHeader
            round={isArtist}
            cover={<Artwork uri={data.artwork} size={220} round={isArtist} style={{ borderRadius: isArtist ? 110 : 6 }} />}
            kind={kind === "album" ? "Albom" : isArtist ? "Sənətçi" : "Playlist"}
            title={data.title}
            meta={
              <Text style={styles.deskMeta} numberOfLines={2}>
                {[data.subtitle, data.tracks.length ? `${data.tracks.length} mahnı` : ""].filter(Boolean).join(" · ")}
              </Text>
            }
          />
          <DeskActions>
            <PlayCircle onPress={() => play(0)} />
            <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, data.tracks.length)), true)} label="Qarışdır" />
            <DownloadAllButton data={data} />
          </DeskActions>
          {data.tracks.length ? <TrackTableHeader showAlbum={kind !== "album"} /> : null}
        </View>
      );
    if (isArtist)
      return (
        <View>
          <View style={{ width, height: width * 0.9 }}>
            <Image source={{ uri: data.artwork }} style={StyleSheet.absoluteFill} contentFit="cover" />
            <LinearGradient colors={["transparent", bgAlpha(0.4), colors.bg]} style={StyleSheet.absoluteFill} />
            <View style={styles.artistName}>
              <Text style={styles.artistTitle} numberOfLines={2}>
                {data.title}
              </Text>
              {data.subtitle ? <Text style={type.subhead}>{data.subtitle}</Text> : null}
            </View>
          </View>
          <View style={styles.buttons}>
            <Pressable onPress={() => play(0)} style={[styles.pill, { backgroundColor: colors.accent }]}>
              <Icon name="play" size={18} color={colors.onAccent} />
              <Text style={[styles.pillText, { color: colors.onAccent }]}>Çal</Text>
            </Pressable>
            <Pressable onPress={() => play(0, true)} style={styles.pill}>
              <Icon name="shuffle" size={18} />
              <Text style={styles.pillText}>Qarışdır</Text>
            </Pressable>
          </View>
          {data.tracks.length ? <Text style={[type.title, styles.sub]}>Populyar</Text> : null}
        </View>
      );
    return (
      <View style={[styles.hero, { paddingTop: insets.top + space(12) }]}>
        <Image source={{ uri: data.artwork }} style={styles.heroBlur} blurRadius={60} contentFit="cover" />
        <LinearGradient colors={[bgAlpha(0.2), colors.bg]} style={StyleSheet.absoluteFill} />
        <Artwork uri={data.artwork} size={Math.min(240, width * 0.62)} style={styles.heroArt} />
        <Text style={[type.title, styles.heroTitle]} numberOfLines={2}>
          {data.title}
        </Text>
        {data.subtitle ? (
          <Text style={[type.subhead, { textAlign: "center" }]} numberOfLines={2}>
            {data.subtitle}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <DownloadAllButton data={data} />
          <Pressable onPress={() => play(0)} style={[styles.pill, styles.pillWide, { backgroundColor: colors.accent }]}>
            <Icon name="play" size={18} color={colors.onAccent} />
            <Text style={[styles.pillText, { color: colors.onAccent }]}>Çal</Text>
          </Pressable>
          <Pressable onPress={() => play(0, true)} style={[styles.pill, styles.pillWide]}>
            <Icon name="shuffle" size={18} />
            <Text style={styles.pillText}>Qarışdır</Text>
          </Pressable>
        </View>
      </View>
    );
  }, [data, isArtist, width, insets.top, desktop]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.root}>
      {state.loading ? (
        <ActivityIndicator style={{ marginTop: insets.top + space(30) }} color={colors.secondary} />
      ) : !data ? (
        <EmptyState icon="alert-circle-outline" title="Açılmadı" body={state.error ?? undefined} />
      ) : (
        <FlatList
          data={data.tracks}
          keyExtractor={(track, i) => `${track.id}-${i}`}
          ListHeaderComponent={header ?? undefined}
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              index={index}
              showArtwork={kind !== "album"}
              onPress={() => play(index)}
              onMore={() => openTrackMenu(item)}
            />
          )}
          ListFooterComponent={
            <View style={{ paddingBottom: BOTTOM_SPACE }}>
              {data.shelves?.map((shelf, i) => <ShelfRow key={`${shelf.title}-${i}`} shelf={shelf} size={140} />)}
            </View>
          }
        />
      )}

      {desktop ? null : (
        <View style={[styles.back, { top: insets.top + space(1) }]}>
          <IconButton name="chevron-back" size={24} onPress={() => router.back()} style={styles.backButton} label="Back" />
        </View>
      )}
      <View style={[styles.mini, { paddingBottom: insets.bottom }]}>
        <MiniPlayer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  hero: { alignItems: "center", paddingHorizontal: space(6), paddingBottom: space(4), overflow: "hidden" },
  heroBlur: { ...StyleSheet.absoluteFill, transform: [{ scale: 1.6 }], opacity: 0.7 },
  heroArt: {
    shadowColor: colors.black,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  heroTitle: { textAlign: "center", marginTop: space(4), marginBottom: space(1) },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space(3), marginTop: space(4), paddingHorizontal: space(4) },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space(1.5),
    height: 42,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    backgroundColor: colors.elevated,
  },
  pillWide: { flex: 1, maxWidth: 150 },
  pillText: { color: colors.text, fontSize: fontSize.body, fontWeight: "700" },
  deskMeta: { color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "500" },
  round: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.elevated,
    alignItems: "center",
    justifyContent: "center",
  },
  progress: { color: colors.secondary, fontSize: fontSize.micro, fontWeight: "700" },
  artistName: { position: "absolute", left: space(4), right: space(4), bottom: space(2) },
  artistTitle: { color: colors.text, fontSize: fontSize.hero, fontWeight: "700", letterSpacing: -1 },
  sub: { paddingHorizontal: space(4), marginTop: space(6), marginBottom: space(1) },
  back: { position: "absolute", left: space(2) },
  backButton: { backgroundColor: blackAlpha(0.35), borderRadius: 20, width: 38, height: 38 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
