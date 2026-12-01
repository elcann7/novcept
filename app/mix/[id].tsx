import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { MixCover } from "../../src/ui/HomeTiles";
import { EmptyState, Icon, IconButton, TrackRow } from "../../src/ui/components";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, radius, space, type, whiteAlpha, blackAlpha, fontSize, screenBg } from "../../src/ui/theme";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { useMixes } from "../../src/store/mixes";
import { usePlayer } from "../../src/store/player";
import { useLibrary } from "../../src/store/library";

export default function MixScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mix = useMixes((state) => state.mixes.find((item) => item.id === id));
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = useDesktop();
  usePageArtwork(desktop ? mix?.covers[0] : undefined);

  if (!mix)
    return (
      <View style={styles.root}>
        <EmptyState icon="disc-outline" title="Miks tapılmadı" />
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
                kind="Miks"
                title={mix.title}
                meta={
                  <Text style={styles.deskMeta} numberOfLines={2}>
                    {mix.subtitle} · {mix.tracks.length} mahnı
                  </Text>
                }
              />
              <DeskActions>
                <PlayCircle onPress={() => play(0)} />
                <IconButton name="shuffle" size={28} color={colors.secondary} onPress={() => play(Math.floor(Math.random() * Math.max(1, mix.tracks.length)), true)} label="Qarışdır" />
                <IconButton name="arrow-down-circle-outline" size={28} color={colors.secondary} onPress={() => void useLibrary.getState().downloadAll(mix.tracks)} label="Yüklə" />
              </DeskActions>
              <TrackTableHeader />
            </View>
          ) : (
          <View style={[styles.hero, { paddingTop: insets.top + space(12) }]}>
            <MixCover mix={mix} size={Math.min(250, width * 0.64)} />
            <Text style={[type.title, styles.title]}>{mix.title}</Text>
            <Text style={[type.subhead, styles.subtitle]} numberOfLines={2}>
              {mix.subtitle}
            </Text>
            <Text style={styles.meta}>Dinlədiklərinə görə · {mix.tracks.length} mahnı</Text>
            <View style={styles.buttons}>
              <Pressable onPress={() => void useLibrary.getState().downloadAll(mix.tracks)} style={styles.round}>
                <Icon name="arrow-down-circle-outline" size={24} />
              </Pressable>
              <Pressable onPress={() => play(0)} style={[styles.pill, { backgroundColor: colors.accent }]}>
                <Icon name="play" size={18} color={colors.onAccent} />
                <Text style={[styles.pillText, { color: colors.onAccent }]}>Çal</Text>
              </Pressable>
              <Pressable onPress={() => play(Math.floor(Math.random() * mix.tracks.length), true)} style={styles.pill}>
                <Icon name="shuffle" size={18} />
                <Text style={styles.pillText}>Qarışdır</Text>
              </Pressable>
            </View>
          </View>
          )
        }
        renderItem={({ item, index }) => (
          <TrackRow track={item} index={index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
        )}
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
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
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  hero: { alignItems: "center", paddingHorizontal: space(6), paddingBottom: space(4) },
  title: { marginTop: space(4) },
  subtitle: { textAlign: "center", marginTop: space(1) },
  deskMeta: { color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "500" },
  meta: { color: colors.tertiary, fontSize: fontSize.caption, marginTop: space(1.5) },
  buttons: { flexDirection: "row", alignItems: "center", gap: space(3), marginTop: space(5) },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space(1.5),
    height: 42,
    paddingHorizontal: space(5),
    borderRadius: radius.pill,
    backgroundColor: whiteAlpha(0.14),
    minWidth: 120,
  },
  pillText: { color: colors.text, fontSize: fontSize.body, fontWeight: "700" },
  round: { width: 42, height: 42, borderRadius: 21, backgroundColor: whiteAlpha(0.14), alignItems: "center", justifyContent: "center" },
  back: { position: "absolute", left: space(2) },
  backButton: { backgroundColor: blackAlpha(0.35), borderRadius: 20, width: 38, height: 38 },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
