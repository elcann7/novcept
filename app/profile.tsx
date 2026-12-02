import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Platform, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NativeSegmentedControl, { type SegmentedControlProps } from "@react-native-segmented-control/segmented-control";
import { Artwork, IconButton } from "../src/ui/components";
import { Press } from "../src/ui/Press";
import { enterItem } from "../src/ui/motion";
import { TextLink } from "../src/ui/feedback";
import { Avatar } from "../src/ui/Avatar";
import { PlaylistCover } from "../src/ui/PlaylistCover";
import { SquareArtwork } from "../src/ui/SquareArtwork";
import { openTrackMenu } from "../src/ui/TrackMenu";
import { colors, panel, radius, screenBg, space, type, whiteAlpha } from "../src/ui/theme";
import { useDesktop } from "../src/ui/desktop/desktop";
import { openPlaylistContextMenu } from "../src/ui/desktop/PlaylistContextMenu";
import { useArtistPhoto } from "../src/services/artistPhoto";
import { searchSongs } from "../src/services/youtube";
import type { Track } from "../src/services/types";
import { useListening, type PlayEntry, type Range, type TopArtist } from "../src/store/plays";
import { useLibrary } from "../src/store/library";
import { usePlayer } from "../src/store/player";
import { usePlaylists } from "../src/store/playlists";
import { useSettings } from "../src/store/settings";
import { BOTTOM_SPACE } from "../src/ui/Shelves";
import { AccountRow } from "../src/ui/AccountRow";
import { useT, type Key, type T } from "../src/i18n";

// the system's own segmented control (its typings predate react 19's class types)
const SegmentedControl = NativeSegmentedControl as unknown as ComponentType<SegmentedControlProps>;

const RANGES: { id: Range; label: Key }[] = [
  { id: "week", label: "profile.week" },
  { id: "month", label: "profile.month" },
  { id: "all", label: "profile.all" },
];

const MARGIN = space(4);
const FEW = 5;
const MANY = 10;

/** 108 267 000 ms -> "30 h 4 min" (the units come from the dictionary) */
function duration(ms: number, t: T) {
  const minutes = Math.round(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return t("common.min", { n: rest });
  return rest ? `${t("common.hour", { n: hours })} ${t("common.min", { n: rest })}` : t("common.hour", { n: hours });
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
    <Animated.View entering={enterItem(1)} style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={type.title}>{title}</Text>
      </View>
      {children}
    </Animated.View>
  );
}

function PillButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Press scale="button" haptic="select" onPress={onPress} baseColor={colors.elevated} hoverColor={panel.elevatedHover} style={styles.pill}>
      <Text style={styles.pillText}>{label}</Text>
    </Press>
  );
}

function TrackLine({ rank, track, onPlay }: { rank: number; track: Track; onPlay: () => void }) {
  const t = useT();
  return (
    <Press scale="row" onPress={onPlay} hoverColor={whiteAlpha(0.06)} style={styles.row}>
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
      <IconButton name="ellipsis-horizontal" size={20} color={colors.secondary} onPress={() => openTrackMenu(track)} label={t("common.more")} style={{ marginRight: -space(2) }} />
    </Press>
  );
}

function ArtistLine({ rank, artist, onOpen }: { rank: number; artist: TopArtist; onOpen: () => void }) {
  const t = useT();
  const photo = useArtistPhoto(artist.artistId, artist.artwork);
  return (
    <Press scale="row" haptic="select" onPress={onOpen} hoverColor={whiteAlpha(0.06)} style={styles.row}>
      <Text style={styles.rank}>{rank}</Text>
      <Artwork uri={photo} size={48} round />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {artist.artist}
        </Text>
        <Text style={type.subhead} numberOfLines={1}>
          {t("profile.plays", { count: artist.plays })}
        </Text>
      </View>
    </Press>
  );
}

function Expander({ open, onPress }: { open: boolean; onPress: () => void }) {
  const t = useT();
  return (
    <TextLink label={open ? t("common.showLess") : t("common.showAll")} onPress={onPress} style={styles.more} />
  );
}

/** the Favorite Song spotlight: one pinned song with 1-tap play, picked from liked / recent songs */
function AnthemCard() {
  const anthem = useSettings((state) => state.pinnedAnthem);
  const liked = useLibrary((state) => state.liked);
  const recent = useLibrary((state) => state.recent);
  const [picking, setPicking] = useState(false);

  const candidates = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const track of [...liked, ...recent]) {
      if (seen.has(track.id)) continue;
      seen.add(track.id);
      list.push(track);
      if (list.length === 24) break;
    }
    return list;
  }, [liked, recent]);

  const pin = (track: Track | null) => {
    useSettings.getState().set({ pinnedAnthem: track });
    setPicking(false);
  };

  return (
    <View style={styles.anthem}>
      <Text style={styles.anthemLabel}>Favorite song</Text>
      {anthem ? (
        <View style={styles.anthemRow}>
          <SquareArtwork track={anthem} size={64} />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {anthem.title}
            </Text>
            <Text style={type.subhead} numberOfLines={1}>
              {anthem.artists[0]?.name}
            </Text>
          </View>
          <Press
            scale="button"
            haptic="select"
            onPress={() => void usePlayer.getState().playTrack(anthem)}
            baseColor={colors.accent}
            hoverColor="#E6E6E6"
            style={styles.anthemPlay}
            accessibilityLabel={`Play ${anthem.title}`}
          >
            <Text style={styles.anthemPlayTxt}>Play</Text>
          </Press>
        </View>
      ) : (
        <Text style={styles.anthemEmpty}>Pin one song that says who you are.</Text>
      )}
      <View style={styles.anthemActions}>
        {candidates.length || anthem ? (
          <TextLink label={picking ? "Close" : anthem ? "Change" : "Pick a song"} onPress={() => setPicking(!picking)} />
        ) : (
          <Text style={styles.anthemEmpty}>Like or play a song first.</Text>
        )}
        {anthem ? <TextLink label="Clear" onPress={() => pin(null)} /> : null}
      </View>
      {picking ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
          {candidates.map((track) => (
            <Press key={track.id} scale="tile" haptic="select" onPress={() => pin(track)} style={styles.cover}>
              <SquareArtwork track={track} size={96} />
              <Text style={styles.coverTitle} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.coverArtist} numberOfLines={1}>
                {track.artists[0]?.name}
              </Text>
            </Press>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

// the listener: who, how much, what. data comes from the listening log (src/store/plays.ts)
export default function ProfileScreen() {
  const t = useT();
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
    const msg = top.length ? t("profile.share", { artists: top.join(", ") }) : t("profile.shareEmpty");
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(msg);
      return;
    }
    void Share.share({ message: msg });
  };

  const likedCount = useLibrary((s) => s.liked.length);
  const libRecent = useLibrary((s) => s.recent);
  const desktopRecent = recent.length ? recent : libRecent.slice(0, 12);
  const shownPlaylists = pinned.length ? pinned : playlists.slice(0, 8);

  if (desktop) {
    return (
      <View style={styles.root}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 64, paddingHorizontal: 28, paddingTop: 22 }}>
          <View style={styles.deskWrap}>
            {/* Top Profile Banner */}
            <View style={styles.deskBanner}>
              <Avatar size={84} />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text style={styles.deskName} numberOfLines={1}>
                  {name.trim() || "Novcept Listener"}
                </Text>
                <Text style={styles.deskHandle} numberOfLines={1}>
                  {handle ? `@${handle}` : "Personal music profile"} · {playlists.length} playlists · {likedCount} liked
                </Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <PillButton label={t("profile.edit")} onPress={() => router.navigate("/settings" as never)} />
                <PillButton label={t("common.share")} onPress={share} />
              </View>
            </View>

            <AnthemCard />

            {/* Range Selector + KPI Strip */}
            <View style={styles.deskMetaBar}>
              <View style={styles.deskRangeBar}>
                {RANGES.map((r) => {
                  const on = range === r.id;
                  return (
                    <Press
                      key={r.id}
                      scale="button"
                      onPress={() => setRange(r.id)}
                      baseColor={on ? colors.text : "transparent"}
                      hoverColor={on ? colors.text : whiteAlpha(0.08)}
                      style={styles.deskRangeBtn}
                    >
                      <Text style={[styles.deskRangeTxt, on && { color: colors.bg, fontWeight: "700" }]}>{t(r.label)}</Text>
                    </Press>
                  );
                })}
              </View>

              <View style={styles.kpiRow}>
                <View style={styles.kpiChip}>
                  <Text style={styles.kpiVal}>{hasData ? duration(listening.totalMs, t) : "0 min"}</Text>
                  <Text style={styles.kpiLbl}>Listening time</Text>
                </View>
                <View style={styles.kpiChip}>
                  <Text style={styles.kpiVal}>{listening.plays}</Text>
                  <Text style={styles.kpiLbl}>Plays</Text>
                </View>
                <View style={styles.kpiChip}>
                  <Text style={styles.kpiVal}>{likedCount}</Text>
                  <Text style={styles.kpiLbl}>Liked songs</Text>
                </View>
              </View>
            </View>

            {/* 2-Column Bento: Top Tracks + Top Artists */}
            <View style={styles.bentoRow}>
              <View style={styles.bentoCard}>
                <View style={styles.bentoHead}>
                  <Text style={styles.bentoTitle}>{t("profile.topSongs")}</Text>
                  {hasData ? <Text style={styles.bentoSub}>{duration(listening.totalMs, t)}</Text> : null}
                </View>
                {shownTracks.length ? (
                  <View style={{ gap: 2 }}>
                    {shownTracks.map((track, i) => (
                      <TrackLine key={track.id} rank={i + 1} track={track} onPlay={() => play(tracks, i)} />
                    ))}
                    {tracks.length > FEW ? <Expander open={allTracks} onPress={() => setAllTracks(!allTracks)} /> : null}
                  </View>
                ) : (
                  <Text style={styles.bentoEmpty}>Play a few tracks to build your Top Songs chart.</Text>
                )}
              </View>

              <View style={styles.bentoCard}>
                <View style={styles.bentoHead}>
                  <Text style={styles.bentoTitle}>{t("profile.topArtists")}</Text>
                </View>
                {shownArtists.length ? (
                  <View style={{ gap: 2 }}>
                    {shownArtists.map((artist, i) => (
                      <ArtistLine key={artist.artist} rank={i + 1} artist={artist} onOpen={() => openArtist(artist)} />
                    ))}
                  </View>
                ) : (
                  <Text style={styles.bentoEmpty}>Your most-played artists will appear here automatically.</Text>
                )}
              </View>
            </View>

            {/* Playlists Bento */}
            {shownPlaylists.length ? (
              <View style={styles.bentoCard}>
                <View style={styles.bentoHead}>
                  <Text style={styles.bentoTitle}>{pinned.length ? t("profile.pinned") : "Your playlists"}</Text>
                  <Press scale="button" onPress={() => router.push("/create")}>
                    <Text style={styles.bentoLink}>+ New playlist</Text>
                  </Press>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
                  {shownPlaylists.map((playlist) => (
                    <View
                      key={playlist.id}
                      {...(Platform.OS === "web" ? ({ onContextMenu: (e: any) => openPlaylistContextMenu(e, playlist) } as object) : null)}
                    >
                      <Press scale="tile" onPress={() => router.push(`/playlist/${playlist.id}`)} style={{ width: 146 }}>
                        <PlaylistCover playlist={playlist} size={146} />
                        <Text style={styles.coverTitle} numberOfLines={1}>
                          {playlist.name}
                        </Text>
                        <Text style={styles.coverArtist} numberOfLines={1}>
                          {t("common.songs", { count: playlist.tracks.length })}
                        </Text>
                      </Press>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Recent Plays Bento */}
            {desktopRecent.length ? (
              <View style={styles.bentoCard}>
                <View style={styles.bentoHead}>
                  <Text style={styles.bentoTitle}>{t("home.recent")}</Text>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
                  {desktopRecent.slice(0, 12).map((track, i) => (
                    <Press key={track.id} scale="tile" onPress={() => play(desktopRecent, i)} style={{ width: 132 }}>
                      <SquareArtwork track={track} size={132} />
                      <Text style={styles.coverTitle} numberOfLines={1}>
                        {track.title}
                      </Text>
                      <Text style={styles.coverArtist} numberOfLines={1}>
                        {track.artists[0]?.name}
                      </Text>
                    </Press>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.top, { paddingTop: desktop ? space(3) : insets.top + space(1) }]}>
        <IconButton name="chevron-back" size={26} onPress={() => router.back()} label={t("common.back")} />
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + BOTTOM_SPACE }}>
        <AccountRow />
        <View style={styles.header}>
          <Avatar size={96} />
          <Text style={[type.largeTitle, styles.name]} numberOfLines={1}>
            {name.trim() || t("menu.profile")}
          </Text>
          {handle ? (
            <Text style={styles.handle} numberOfLines={1}>
              @{handle}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <PillButton label={t("profile.edit")} onPress={() => router.push("/edit-profile")} />
            <PillButton label={t("common.share")} onPress={share} />
          </View>
        </View>

        <AnthemCard />

        <View style={styles.segmentedBox}>
          <SegmentedControl
            values={RANGES.map((r) => t(r.label))}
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
              {duration(listening.totalMs, t)}
            </Text>
            <Text style={styles.totalLabel}>{t("profile.totalLabel", { count: listening.plays })}</Text>
          </View>
        ) : null}

        {shownTracks.length ? (
          <Section title={t("profile.topSongs")}>
            {shownTracks.map((track, i) => (
              <TrackLine key={track.id} rank={i + 1} track={track} onPlay={() => play(tracks, i)} />
            ))}
            {tracks.length > FEW ? <Expander open={allTracks} onPress={() => setAllTracks(!allTracks)} /> : null}
          </Section>
        ) : null}

        {shownArtists.length ? (
          <Section title={t("profile.topArtists")}>
            {shownArtists.map((artist, i) => (
              <ArtistLine key={artist.artist} rank={i + 1} artist={artist} onOpen={() => openArtist(artist)} />
            ))}
          </Section>
        ) : null}

        {recent.length ? (
          <Section title={t("home.recent")}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {recent.map((track, i) => (
                <Press key={track.id} scale="tile" haptic="select" onPress={() => play(recent, i)} style={styles.cover}>
                  <SquareArtwork track={track} size={120} />
                  <Text style={styles.coverTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.coverArtist} numberOfLines={1}>
                    {track.artists[0]?.name}
                  </Text>
                </Press>
              ))}
            </ScrollView>
          </Section>
        ) : null}

        {pinned.length ? (
          <Section title={t("profile.pinned")}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {pinned.map((playlist) => (
                <Press key={playlist.id} scale="tile" haptic="select" onPress={() => router.push(`/playlist/${playlist.id}`)} style={styles.cover}>
                  <PlaylistCover playlist={playlist} size={120} />
                  <Text style={styles.coverTitle} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.coverArtist} numberOfLines={1}>
                    {t("common.songs", { count: playlist.tracks.length })}
                  </Text>
                </Press>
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
  deskWrap: { width: "100%", maxWidth: 1020, alignSelf: "center", gap: 20 },
  deskBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    padding: 22,
    borderRadius: 18,
    backgroundColor: whiteAlpha(0.05),
    borderWidth: 1,
    borderColor: whiteAlpha(0.09),
  },
  deskName: { fontSize: 30, fontWeight: "800", letterSpacing: -0.8, color: colors.text },
  deskHandle: { fontSize: 13.5, color: colors.secondary },
  deskMetaBar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 },
  deskRangeBar: { flexDirection: "row", padding: 3, borderRadius: 11, backgroundColor: whiteAlpha(0.065), gap: 3 },
  deskRangeBtn: { height: 32, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  deskRangeTxt: { fontSize: 12.5, fontWeight: "600", color: colors.secondary },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: whiteAlpha(0.05),
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
    alignItems: "flex-start",
  },
  kpiVal: { fontSize: 16, fontWeight: "800", color: colors.text, letterSpacing: -0.3 },
  kpiLbl: { fontSize: 11, color: colors.tertiary, marginTop: 1 },
  bentoRow: { flexDirection: "row", flexWrap: "wrap", gap: 18 },
  bentoCard: {
    flex: 1,
    minWidth: 360,
    padding: 18,
    borderRadius: 18,
    backgroundColor: whiteAlpha(0.045),
    borderWidth: 1,
    borderColor: whiteAlpha(0.085),
    gap: 12,
  },
  bentoHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  bentoTitle: { fontSize: 18, fontWeight: "800", letterSpacing: -0.4, color: colors.text },
  bentoSub: { fontSize: 13, fontWeight: "700", color: colors.secondary },
  bentoLink: { fontSize: 12.5, fontWeight: "700", color: colors.secondary },
  bentoEmpty: { fontSize: 13, color: colors.tertiary, paddingVertical: 14 },
  anthem: {
    marginHorizontal: MARGIN,
    marginTop: space(6),
    padding: space(4),
    gap: space(3),
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  anthemLabel: { ...type.micro, textTransform: "uppercase", letterSpacing: 0.6, color: colors.tertiary },
  anthemRow: { flexDirection: "row", alignItems: "center", gap: space(3) },
  anthemPlay: { height: 36, paddingHorizontal: space(5), borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  anthemPlayTxt: { color: colors.onAccent, fontSize: 14, fontWeight: "700" },
  anthemEmpty: { ...type.subhead, color: colors.tertiary },
  anthemActions: { flexDirection: "row", alignItems: "center", gap: space(5) },
  top: { paddingHorizontal: space(2), paddingBottom: space(1), alignItems: "flex-start" },
  header: { alignItems: "center", paddingHorizontal: MARGIN, paddingTop: space(2) },
  name: { marginTop: space(4), maxWidth: "100%" },
  handle: { ...type.body, color: colors.secondary, marginTop: space(1) },
  buttons: { flexDirection: "row", gap: space(2), marginTop: space(5) },
  pill: { height: 36, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.elevated, alignItems: "center", justifyContent: "center" },
  pillText: { ...type.subhead, color: colors.text, fontWeight: "600" },
  segmentedBox: { paddingHorizontal: MARGIN, marginTop: space(7) },
  total: { paddingHorizontal: MARGIN, marginTop: space(7) },
  totalNumber: { ...type.display },
  totalLabel: { ...type.subhead, marginTop: space(1) },
  section: { marginTop: space(8) },
  sectionHead: { paddingHorizontal: MARGIN, marginBottom: space(3) },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), marginHorizontal: space(2), paddingHorizontal: space(2), paddingVertical: space(2), borderRadius: radius.md },
  rank: { ...type.bodyStrong, width: 20, color: colors.secondary, textAlign: "center", fontVariant: ["tabular-nums"] },
  rowText: { flex: 1 },
  rowTitle: { ...type.bodyStrong },
  more: { paddingHorizontal: MARGIN, paddingTop: space(3), alignSelf: "flex-start" },
  shelf: { paddingHorizontal: MARGIN, gap: space(3), paddingTop: space(1) },
  cover: { width: 120 },
  coverTitle: { ...type.bodyStrong, fontSize: 13, marginTop: space(2) },
  coverArtist: { ...type.caption, color: colors.secondary, fontWeight: "400", marginTop: 1 },
});
