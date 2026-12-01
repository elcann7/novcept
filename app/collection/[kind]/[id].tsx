import { useMemo } from "react";
import {
  FlatList,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { Text } from "../../../src/ui/Text";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { album, artist, playlist } from "../../../src/services/youtube";
import type { Collection, CollectionKind } from "../../../src/services/types";
import { useAsync } from "../../../src/ui/useAsync";
import { Artwork, BackButton, EmptyState, Icon, IconButton, PillButton, RoundButton, TrackRow, heroTitleStyle } from "../../../src/ui/components";
import { RowsSkeleton, Skeleton } from "../../../src/ui/Skeleton";
import { BOTTOM_SPACE, ShelfRow } from "../../../src/ui/Shelves";
import { MiniPlayer } from "../../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../../src/ui/TrackMenu";
import { colors, space, type, bgAlpha, screenBg } from "../../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../../src/ui/desktop/Cards";
import { usePlayer } from "../../../src/store/player";
import { useLibrary } from "../../../src/store/library";
import { useT } from "../../../src/i18n";

const loaders: Record<CollectionKind, (id: string) => Promise<Collection>> = { album, playlist, artist };

function DownloadAllButton({ data }: { data: Collection }) {
  const t = useT();
  const downloads = useLibrary((s) => s.downloads);
  const downloading = useLibrary((s) => s.downloading);
  const total = data.tracks.length;
  const done = data.tracks.filter((track) => downloads[track.id]).length;
  const busy = data.tracks.some((track) => downloading[track.id]);
  const all = total > 0 && done === total;
  return (
    <RoundButton label={t("common.download")} disabled={all || busy} onPress={() => void useLibrary.getState().downloadAll(data.tracks)}>
      {busy ? (
        <Text style={styles.progress}>
          {done}/{total}
        </Text>
      ) : (
        <Icon name={all ? "arrow-down-circle" : "arrow-down-circle-outline"} size={24} color={all ? colors.secondary : colors.text} />
      )}
    </RoundButton>
  );
}

export default function CollectionScreen() {
  const t = useT();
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
            kind={kind === "album" ? t("common.album") : isArtist ? t("common.artist") : t("common.playlist")}
            title={data.title}
            meta={
              <Text style={styles.deskMeta} numberOfLines={2}>
                {[data.subtitle, data.tracks.length ? t("common.songs", { count: data.tracks.length }) : ""].filter(Boolean).join(" · ")}
              </Text>
            }
          />
          <DeskActions>
            <PlayCircle onPress={() => play(0)} />
            <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, data.tracks.length)), true)} label={t("common.shuffle")} />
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
              <Text style={type.display} numberOfLines={2}>
                {data.title}
              </Text>
              {data.subtitle ? <Text style={type.subhead}>{data.subtitle}</Text> : null}
            </View>
          </View>
          <View style={styles.buttons}>
            <PillButton primary icon="play" label={t("common.play")} onPress={() => play(0)} />
            <PillButton icon="shuffle" label={t("common.shuffle")} onPress={() => play(0, true)} />
          </View>
          {data.tracks.length ? <Text style={[type.title, styles.sub]}>{t("common.popular")}</Text> : null}
        </View>
      );
    return (
      <View style={[styles.hero, { paddingTop: insets.top + space(12) }]}>
        <Image source={{ uri: data.artwork }} style={styles.heroBlur} blurRadius={60} contentFit="cover" />
        <LinearGradient colors={[bgAlpha(0.2), colors.bg]} style={StyleSheet.absoluteFill} />
        <Artwork uri={data.artwork} size={Math.min(240, width * 0.62)} style={styles.heroArt} />
        <Text style={[heroTitleStyle(data.title), styles.heroTitle]} numberOfLines={2}>
          {data.title}
        </Text>
        {data.subtitle ? (
          <Text style={[type.subhead, { alignSelf: "stretch", textAlign: "left" }]} numberOfLines={2}>
            {data.subtitle}
          </Text>
        ) : null}
        <View style={styles.buttons}>
          <DownloadAllButton data={data} />
          <PillButton primary icon="play" label={t("common.play")} onPress={() => play(0)} style={styles.pillWide} />
          <PillButton icon="shuffle" label={t("common.shuffle")} onPress={() => play(0, true)} style={styles.pillWide} />
        </View>
      </View>
    );
  }, [data, isArtist, width, insets.top, desktop, t]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={styles.root}>
      {state.loading ? (
        <View style={{ paddingTop: insets.top + space(14), alignItems: "center" }}>
          <Skeleton width={Math.min(240, width * 0.62)} height={Math.min(240, width * 0.62)} radiusValue={8} />
          <Skeleton width={180} height={28} style={{ marginTop: space(5), marginBottom: space(6) }} />
          <View style={{ alignSelf: "stretch" }}>
            <RowsSkeleton count={6} />
          </View>
        </View>
      ) : !data ? (
        <EmptyState icon="alert-circle-outline" title={t("collection.failed")} body={state.error ?? undefined} />
      ) : (
        <FlatList
          data={data.tracks}
          keyExtractor={(track, i) => `${track.id}-${i}`}
          ListHeaderComponent={header ?? undefined}
          renderItem={({ item, index }) => (
            <TrackRow
              track={item}
              index={index}
              enter={index}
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
        <BackButton top={insets.top + space(1)} />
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
  heroTitle: { alignSelf: "stretch", textAlign: "left", marginTop: space(4), marginBottom: space(1) },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", alignSelf: "stretch", gap: space(3), marginTop: space(4), paddingHorizontal: space(4) },
  pillWide: { flex: 1, maxWidth: 150 },
  deskMeta: { ...type.subhead, fontWeight: "500" },
  progress: { ...type.micro, color: colors.secondary, letterSpacing: 0 },
  artistName: { position: "absolute", left: space(4), right: space(4), bottom: space(2) },
  sub: { paddingHorizontal: space(4), marginTop: space(6), marginBottom: space(1) },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
