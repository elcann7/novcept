import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Artwork, IconButton } from "../src/ui/components";
import { Avatar } from "../src/ui/Avatar";
import { PlaylistCover } from "../src/ui/PlaylistCover";
import { SquareArtwork } from "../src/ui/SquareArtwork";
import { openTrackMenu } from "../src/ui/TrackMenu";
import { colors, fontSize, radius, screenBg, space, type, whiteAlpha } from "../src/ui/theme";
import { useDesktop } from "../src/ui/desktop/desktop";
import { useArtistPhoto } from "../src/services/artistPhoto";
import { searchSongs } from "../src/services/youtube";
import type { Track } from "../src/services/types";
import { useListening, type PlayEntry, type Range, type TopArtist } from "../src/store/plays";
import { usePlayer } from "../src/store/player";
import { usePlaylists } from "../src/store/playlists";
import { useSettings } from "../src/store/settings";
import { BOTTOM_SPACE } from "../src/ui/Shelves";
import { AccountRow } from "../src/ui/AccountRow";

// the system's own segmented control (its typings predate react 19's class types)
const SegmentedControl = NativeSegmentedControl as unknown as ComponentType<SegmentedControlProps>;

const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "Həftə" },
  { id: "month", label: "Ay" },
  { id: "all", label: "Hamısı" },
];

const MARGIN = space(4);
const FEW = 5;
const MANY = 10;

/** 108 267 000 ms -> "30 saat 4 dəq" */
function duration(ms: number) {
  const minutes = Math.round(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} dəq`;
  return rest ? `${hours} saat ${rest} dəq` : `${hours} saat`;
}

const trackOf = (row: { trackId: string; title: string; artist: string; artwork: string; durationMs?: number; artistId?: string | null }): Track => ({
  id: row.trackId,
  title: row.title,
  artists: [{ name: row.artist, ...(row.artistId ? { id: row.artistId } : null) }],
  durationMs: row.durationMs ?? 0,
  artwork: row.artwork,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={type.title}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function PillButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.pill, pressed && { opacity: 0.6 }]}>
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

function TrackLine({ rank, track, onPlay }: { rank: number; track: Track; onPlay: () => void }) {
  return (
    <Pressable onPress={onPlay} style={({ pressed }) => [styles.row, pressed && { backgroundColor: whiteAlpha(0.05) }]}>
      <Text style={styles.rank}>{rank}</Text>
      <SquareArtwork track={track} size={48} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {track.artists[0]?.name}
        </Text>
      </View>
      <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={() => openTrackMenu(track)} label="Daha çox" />
    </Pressable>
  );
}

function ArtistLine({ rank, artist, onOpen }: { rank: number; artist: TopArtist; onOpen: () => void }) {
  const photo = useArtistPhoto(artist.artistId, artist.artwork);
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.row, pressed && { backgroundColor: whiteAlpha(0.05) }]}>
      <Text style={styles.rank}>{rank}</Text>
      <Artwork uri={photo} size={48} round />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {artist.artist}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {artist.plays} dinləmə
        </Text>
      </View>
    </Pressable>
  );
}

function Expander({ open, onPress }: { open: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.more}>
      <Text style={styles.moreText}>{open ? "Daha az göstər" : "Hamısını göstər"}</Text>
    </Pressable>
  );
}

// the listener: who, how much, what. data comes from the listening log (src/store/plays.ts)
export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const desktop = useDesktop();
  const name = useSettings((state) => state.displayName);
  const handle = useSettings((state) => state.handle);
  const playlists = usePlaylists((state) => state.playlists);
  const [range, setRange] = useState<Range>("week");
  const [allTracks, setAllTracks] = useState(false);
  const listening = useListening(range);

  const tracks = useMemo(() => listening.tracks.map((row) => trackOf(row)), [listening.tracks]);
  const shownTracks = tracks.slice(0, allTracks ? MANY : FEW);
  const shownArtists = listening.artists.slice(0, FEW);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const row of listening.recent as PlayEntry[]) {
      if (seen.has(row.trackId)) continue;
      seen.add(row.trackId);
      list.push(trackOf(row));
      if (list.length === 20) break;
    }
    return list;
  }, [listening.recent]);
  const pinned = playlists.filter((playlist) => playlist.pinned);
  const hasData = listening.plays > 0 || listening.totalMs > 0;

  const play = (list: Track[], index: number) => void usePlayer.getState().playTracks(list, index, { radio: true });

  const openArtist = (artist: TopArtist) => {
    if (artist.artistId) return router.push(`/collection/artist/${encodeURIComponent(artist.artistId)}` as never);
    // no id in the log: start their songs from a search
    void searchSongs(artist.artist).then((found) => {
      if (found.length) void usePlayer.getState().playTracks(found, 0);
    });
  };

  const share = () => {
    const top = listening.artists.slice(0, 3).map((artist) => artist.artist);
    void Share.share({ message: top.length ? `Novcept-də dinlədiklərim: ${top.join(", ")}` : "Novcept-də musiqi dinləyirəm" });
  };

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: desktop ? space(3) : insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label="Geri" />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + BOTTOM_SPACE }}>
        <AccountRow />
        <View style={styles.header}>
          <Avatar size={96} />
          <Text style={[type.largeTitle, styles.name]} numberOfLines={1}>
            {name.trim() || "Profil"}
          </Text>
          {handle ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{handle}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <PillButton label="Profili redaktə et" onPress={() => router.push("/edit-profile")} />
            <PillButton label="Paylaş" onPress={share} />
          </View>
        </View>

        <View style={styles.segmentedBox}>
          <SegmentedControl
            values={RANGES.map((r) => r.label)}
            selectedIndex={RANGES.findIndex((r) => r.id === range)}
            onChange={(event) => setRange(RANGES[event.nativeEvent.selectedSegmentIndex]?.id ?? "week")}
            appearance="dark"
            tintColor={colors.accent}
            fontStyle={{ color: colors.text }}
            activeFontStyle={{ color: colors.onAccent }}
          />
        </View>

        {hasData ? (
          <View style={styles.total}>
            <Text style={styles.totalNumber} numberOfLines={1} adjustsFontSizeToFit>
              {duration(listening.totalMs)}
            </Text>
            <Text style={styles.totalLabel}>dinləmə · {listening.plays} mahnı çalındı</Text>
          </View>
        ) : null}

        {shownTracks.length ? (
          <Section title="Top mahnılar">
            {shownTracks.map((track, i) => (
              <TrackLine key={track.id} rank={i + 1} track={track} onPlay={() => play(tracks, i)} />
            ))}
            {tracks.length > FEW ? <Expander open={allTracks} onPress={() => setAllTracks(!allTracks)} /> : null}
          </Section>
        ) : null}

        {shownArtists.length ? (
          <Section title="Top ifaçılar">
            {shownArtists.map((artist, i) => (
              <ArtistLine key={artist.artist} rank={i + 1} artist={artist} onOpen={() => openArtist(artist)} />
            ))}
          </Section>
        ) : null}

        {recent.length ? (
          <Section title="Son dinlənənlər">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {recent.map((track, i) => (
                <Pressable key={track.id} onPress={() => play(recent, i)} style={styles.cover}>
                  <SquareArtwork track={track} size={120} />
                  <Text style={styles.coverTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.coverArtist} numberOfLines={1}>
                    {track.artists[0]?.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        ) : null}

        {pinned.length ? (
          <Section title="Sancılmış playlistlər">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {pinned.map((playlist) => (
                <Pressable key={playlist.id} onPress={() => router.push(`/playlist/${playlist.id}`)} style={styles.cover}>
                  <PlaylistCover playlist={playlist} size={120} />
                  <Text style={styles.coverTitle} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.coverArtist} numberOfLines={1}>
                    {playlist.tracks.length} mahnı
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { paddingHorizontal: space(2), paddingBottom: space(1), alignItems: "flex-start" },
  header: { alignItems: "center", paddingHorizontal: MARGIN, paddingTop: space(2) },
  name: { marginTop: space(4), maxWidth: "100%" },
  handle: { color: colors.secondary, fontSize: fontSize.body, marginTop: 2 },
  buttons: { flexDirection: "row", gap: space(2), marginTop: space(5) },
  pill: { height: 36, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  pillText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
  segmentedBox: { paddingHorizontal: MARGIN, marginTop: space(7) },
  total: { paddingHorizontal: MARGIN, marginTop: space(7) },
  totalNumber: { ...type.display },
  totalLabel: { color: colors.secondary, fontSize: fontSize.subhead, marginTop: 2 },
  section: { marginTop: space(9) },
  sectionHead: { paddingHorizontal: MARGIN, marginBottom: space(2) },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: MARGIN, paddingVertical: space(2) },
  rank: { width: 20, color: colors.secondary, fontSize: fontSize.body, fontWeight: "600", textAlign: "center", fontVariant: ["tabular-nums"] },
  rowText: { flex: 1 },
  rowTitle: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  more: { paddingHorizontal: MARGIN, paddingTop: space(3), alignSelf: "flex-start" },
  moreText: { color: colors.secondary, fontSize: fontSize.subhead, fontWeight: "600" },
  shelf: { paddingHorizontal: MARGIN, gap: space(3), paddingTop: space(1) },
  cover: { width: 120 },
  coverTitle: { color: colors.text, fontSize: fontSize.small, fontWeight: "600", marginTop: space(2) },
  coverArtist: { color: colors.secondary, fontSize: fontSize.caption, marginTop: 1 },
});
