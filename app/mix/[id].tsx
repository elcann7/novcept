import { FlatList, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { MixCover } from "../../src/ui/HomeTiles";
import { BackButton, EmptyState, Icon, IconButton, PillButton, RoundButton, TrackRow, heroTitleStyle } from "../../src/ui/components";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, space, type, screenBg } from "../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { useMixes } from "../../src/store/mixes";
import { usePlayer } from "../../src/store/player";
import { useLibrary } from "../../src/store/library";
import { mixSubtitle, mixTitle } from "../../src/services/mixes";
import { useT } from "../../src/i18n";

export default function MixScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const mix = useMixes((state) => state.mixes.find((item) => item.id === id));
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = useDesktop();
  usePageArtwork(desktop ? mix?.covers[0] : undefined);

  if (!mix)
    return (
      <View style={styles.root}>
        <EmptyState icon="disc-outline" title={t("mix.notFound")} />
      </View>
    );

  const play = (index: number, shuffle = false) => {
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(mix.tracks, index, { radio: true });
  };

  return (
    <View style={styles.root}>
      <View style={styles.ambient}>
        <AmbientBackground uri={mix.covers[0]} dim={0.45} />
      </View>
      <FlatList
        data={mix.tracks}
        keyExtractor={(track, i) => `${track.id}-${i}`}
        ListHeaderComponent={
          desktop ? (
            <View>
              <DeskPageHeader
                cover={<MixCover mix={mix} size={220} />}
                kind={t("common.mix")}
                title={mixTitle(mix, t)}
                meta={
                  <Text style={styles.deskMeta} numberOfLines={2}>
                    {mixSubtitle(mix, t)} · {t("common.songs", { count: mix.tracks.length })}
                  </Text>
                }
              />
              <DeskActions>
                <PlayCircle onPress={() => play(0)} />
                <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, mix.tracks.length)), true)} label={t("common.shuffle")} />
                <IconButton name="arrow-down-circle-outline" size={28} color={colors.secondary} onPress={() => void useLibrary.getState().downloadAll(mix.tracks)} label={t("common.download")} />
              </DeskActions>
              <TrackTableHeader />
            </View>
          ) : (
          <View style={[styles.hero, { paddingTop: insets.top + space(12) }]}>
            <MixCover mix={mix} size={Math.min(250, width * 0.64)} />
            <Text style={[heroTitleStyle(mixTitle(mix, t)), styles.title]} numberOfLines={2}>{mixTitle(mix, t)}</Text>
            <Text style={[type.subhead, styles.subtitle]} numberOfLines={2}>
              {mixSubtitle(mix, t)}
            </Text>
            <Text style={styles.meta}>{t("mix.basedOn")} · {t("common.songs", { count: mix.tracks.length })}</Text>
            <View style={styles.buttons}>
              <RoundButton label={t("common.download")} onPress={() => void useLibrary.getState().downloadAll(mix.tracks)}>
                <Icon name="arrow-down-circle-outline" size={24} />
              </RoundButton>
              <PillButton primary icon="play" label={t("common.play")} onPress={() => play(0)} style={styles.pillWide} />
              <PillButton icon="shuffle" label={t("common.shuffle")} onPress={() => play(Math.floor(Math.random() * mix.tracks.length), true)} style={styles.pillWide} />
            </View>
          </View>
          )
        }
        renderItem={({ item, index }) => (
          <TrackRow track={item} index={index} enter={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
        )}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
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
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  hero: { alignItems: "center", paddingHorizontal: space(6), paddingBottom: space(4) },
  title: { marginTop: space(5), alignSelf: "stretch", textAlign: "left" },
  subtitle: { alignSelf: "stretch", textAlign: "left", marginTop: space(2) },
  deskMeta: { ...type.subhead, fontWeight: "500" },
  meta: { ...type.caption, marginTop: space(2), alignSelf: "stretch" },
  buttons: { flexDirection: "row", alignItems: "center", gap: space(3), alignSelf: "stretch", marginTop: space(5) },
  pillWide: { flex: 1, maxWidth: 140, paddingHorizontal: space(3) },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
