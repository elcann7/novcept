import { useMemo, useState, type ReactNode } from "react";
import { Platform, ScrollView, Share, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TextInput } from "../ui/Text";
import { Artwork, Icon, IconButton } from "../ui/components";
import { Press } from "../ui/Press";
import { Avatar } from "../ui/Avatar";
import { TextLink } from "../ui/feedback";
import { PlaylistCover } from "../ui/PlaylistCover";
import { SquareArtwork } from "../ui/SquareArtwork";
import { openTrackMenu } from "../ui/TrackMenu";
import { enterItem } from "../ui/motion";
import { BOTTOM_SPACE } from "../ui/Shelves";
import { colors, screenBg, whiteAlpha } from "../ui/theme";
import { useArtistPhoto } from "../services/artistPhoto";
import { searchSongs } from "../services/youtube";
import type { Track } from "../services/types";
import { confirmSignOut, openSignIn, useAccount } from "../backend/account";
import { useListening, type PlayEntry, type Range, type TopArtist } from "../store/plays";
import { useLibrary } from "../store/library";
import { usePlayer } from "../store/player";
import { usePlaylists } from "../store/playlists";
import { useSettings } from "../store/settings";
import { useT, type Key, type T } from "../i18n";

const HAIRLINE = whiteAlpha(0.08);

const RANGES: { id: Range; label: Key }[] = [
  { id: "week", label: "profile.week" },
  { id: "month", label: "profile.month" },
  { id: "all", label: "profile.all" },
];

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

function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function Heading({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Text style={styles.headingText}>{title}</Text>
      {right}
    </View>
  );
}

function Button({ label, icon, primary, onPress }: { label: string; icon?: "pencil" | "settings-outline"; primary?: boolean; onPress: () => void }) {
  return (
    <Press
      scale="button"
      haptic="select"
      onPress={onPress}
      baseColor={primary ? colors.accent : "transparent"}
      hoverColor={primary ? "#E6E6E8" : whiteAlpha(0.06)}
      style={[styles.button, primary ? styles.buttonPrimary : styles.buttonGhost]}
    >
      {icon ? <Icon name={icon} size={15} color={primary ? colors.bg : colors.text} /> : null}
      <Text style={[styles.buttonText, primary && { color: colors.bg }]}>{label}</Text>
    </Press>
  );
}

function TrackLine({ rank, track, onPlay, count }: { rank: number; track: Track; onPlay: () => void; count?: number }) {
  return (
    <Press scale="row" onPress={onPlay} onLongPress={() => openTrackMenu(track)} hoverColor={whiteAlpha(0.06)} style={styles.line}>
      <Text style={styles.rank}>{rank}</Text>
      <SquareArtwork track={track} size={40} style={styles.thumb} />
      <View style={styles.lineText}>
        <Text style={styles.lineTitle} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.lineSub} numberOfLines={1}>
          {track.artists[0]?.name}
        </Text>
      </View>
      {count ? <Text style={styles.count}>{count}×</Text> : null}
    </Press>
  );
}

function ArtistCell({ artist, onOpen }: { artist: TopArtist; onOpen: () => void }) {
  const t = useT();
  const photo = useArtistPhoto(artist.artistId, artist.artwork);
  return (
    <Press scale="tile" haptic="select" onPress={onOpen} style={styles.artistCell}>
      <Artwork uri={photo} size={104} style={styles.artistArt} />
      <Text style={styles.lineTitle} numberOfLines={1}>
        {artist.artist}
      </Text>
      <Text style={styles.lineSub} numberOfLines={1}>
        {t("profile.plays", { count: artist.plays })}
      </Text>
    </Press>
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
    <Card style={styles.section}>
      <Text style={styles.eyebrow}>FAVORITE SONG</Text>
      {anthem ? (
        <View style={styles.anthemRow}>
          <SquareArtwork track={anthem} size={72} style={styles.anthemArt} />
          <View style={styles.lineText}>
            <Text style={styles.anthemTitle} numberOfLines={1}>
              {anthem.title}
            </Text>
            <Text style={styles.lineSub} numberOfLines={1}>
              {anthem.artists[0]?.name}
            </Text>
          </View>
          <Press
            scale="button"
            haptic="select"
            onPress={() => void usePlayer.getState().playTrack(anthem)}
            baseColor={colors.accent}
            hoverColor="#E6E6E8"
            accessibilityLabel={`Play ${anthem.title}`}
            style={styles.anthemPlay}
          >
            <Icon name="play" size={13} color={colors.bg} />
            <Text style={styles.anthemPlayText}>Play</Text>
          </Press>
        </View>
      ) : (
        <Text style={styles.empty}>Pin one song that says who you are.</Text>
      )}
      <View style={styles.anthemActions}>
        {candidates.length || anthem ? (
          <TextLink label={picking ? "Close" : anthem ? "Change" : "Pick a song"} onPress={() => setPicking(!picking)} />
        ) : (
          <Text style={styles.empty}>Like or play a song first.</Text>
        )}
        {anthem ? <TextLink label="Clear" onPress={() => pin(null)} /> : null}
      </View>
      {picking ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickShelf}>
          {candidates.map((track) => (
            <Press key={track.id} scale="tile" haptic="select" onPress={() => pin(track)} style={{ width: 96 }}>
              <SquareArtwork track={track} size={96} style={styles.thumb} />
              <Text style={[styles.lineTitle, { marginTop: 6 }]} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.lineSub} numberOfLines={1}>
                {track.artists[0]?.name}
              </Text>
            </Press>
          ))}
        </ScrollView>
      ) : null}
    </Card>
  );
}

function AccountCard() {
  const { enabled, ready, signedIn, email } = useAccount();
  if (!enabled) {
    return (
      <Card style={styles.section}>
        <Text style={styles.eyebrow}>ACCOUNT</Text>
        <Text style={styles.accountMain}>Local Studio Profile</Text>
        <Text style={styles.lineSub}>Your library lives on this device.</Text>
      </Card>
    );
  }
  return (
    <Card style={styles.section}>
      <Text style={styles.eyebrow}>ACCOUNT</Text>
      {!ready ? (
        <Text style={styles.lineSub}>Checking your account…</Text>
      ) : signedIn ? (
        <View style={styles.accountRow}>
          <View style={styles.lineText}>
            <Text style={styles.accountMain} numberOfLines={1}>
              {email}
            </Text>
            <Text style={styles.lineSub}>Signed in · library synced</Text>
          </View>
          <Button label="Sign out" onPress={confirmSignOut} />
        </View>
      ) : (
        <View style={styles.accountRow}>
          <View style={styles.lineText}>
            <Text style={styles.accountMain}>Guest</Text>
            <Text style={styles.lineSub}>Sign in to sync your library across devices.</Text>
          </View>
          <Button label="Sign In" primary onPress={openSignIn} />
        </View>
      )}
    </Card>
  );
}

// Novcept-PC's ProfileScreen on a phone: banner, avatar + name, bio, stats strip, favorite song,
// top artists / songs and recently played. data comes from the listening log (src/store/plays.ts)
export function ProfileScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const name = useSettings((state) => state.displayName);
  const handle = useSettings((state) => state.handle);
  const avatarUri = useSettings((state) => state.avatarUri);
  const bio = useSettings((state) => state.bio);
  const playlists = usePlaylists((state) => state.playlists);
  const likedList = useLibrary((state) => state.liked);
  const downloads = useLibrary((state) => Object.keys(state.downloads).length);
  const libRecent = useLibrary((state) => state.recent);
  const { signedIn } = useAccount();

  const [range, setRange] = useState<Range>("month");
  const [allTracks, setAllTracks] = useState(false);
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(bio);
  const listening = useListening(range);

  const tracks = useMemo(() => listening.tracks.map((row) => ({ track: trackOf(row), count: row.plays })), [listening.tracks]);
  const shownTracks = tracks.slice(0, allTracks ? MANY : FEW);
  const shownArtists = listening.artists.slice(0, 6);
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const list: Track[] = [];
    for (const row of listening.recent as PlayEntry[]) {
      if (seen.has(row.trackId)) continue;
      seen.add(row.trackId);
      list.push(trackOf(row));
      if (list.length === 12) break;
    }
    return list.length ? list : libRecent.slice(0, 12);
  }, [listening.recent, libRecent]);
  const pinned = playlists.filter((playlist) => playlist.pinned);
  const shownPlaylists = pinned.length ? pinned : playlists.slice(0, 8);
  const hasData = listening.plays > 0 || listening.totalMs > 0;
  const backdrop = avatarUri || recent[0]?.artwork || likedList[0]?.artwork;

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

  const saveBio = () => {
    useSettings.getState().set({ bio: bioDraft.trim() });
    setEditingBio(false);
  };

  const stats = [
    { label: "Listening time", value: hasData ? duration(listening.totalMs, t) : "0 min" },
    { label: "Plays", value: String(listening.plays) },
    { label: "Liked", value: String(likedList.length) },
    { label: "Downloads", value: String(downloads) },
  ];

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: BOTTOM_SPACE }}>
        {/* Banner */}
        <View style={styles.banner}>
          {backdrop ? <Image source={{ uri: backdrop }} style={[StyleSheet.absoluteFill, { opacity: 0.4 }]} contentFit="cover" blurRadius={50} /> : null}
          <LinearGradient colors={["rgba(9,9,11,0)", "rgba(9,9,11,0.55)"]} locations={[0.4, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
        </View>

        {/* Identity */}
        <View style={styles.identity}>
          <View style={styles.avatarFrame}>
            <Avatar size={84} />
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {name.trim() || "Novcept Listener"}
          </Text>
          <View style={styles.metaRow}>
            {handle ? <Text style={styles.lineSub}>@{handle}</Text> : null}
            <View style={styles.chip}>
              <Icon name={signedIn ? "checkmark" : "person-outline"} size={10} color={colors.secondary} />
              <Text style={styles.chipText}>{signedIn ? "novcept.com" : "Local Studio Profile"}</Text>
            </View>
          </View>
          <View style={styles.buttons}>
            <Button label="Edit Profile" icon="pencil" primary onPress={() => router.push("/edit-profile")} />
            <Button label="Settings" icon="settings-outline" onPress={() => router.push("/settings")} />
            <IconButton name="share-outline" size={20} onPress={share} label={t("common.share")} haptic="select" />
          </View>
        </View>

        {/* Bio */}
        <View style={styles.bio}>
          {editingBio ? (
            <View>
              <TextInput
                autoFocus
                multiline
                maxLength={240}
                value={bioDraft}
                onChangeText={setBioDraft}
                placeholder="Add a short bio about what you're listening to…"
                placeholderTextColor={colors.tertiary}
                style={styles.bioInput}
              />
              <View style={styles.bioActions}>
                <Button label="Save" primary onPress={saveBio} />
                <Button
                  label="Cancel"
                  onPress={() => {
                    setBioDraft(bio);
                    setEditingBio(false);
                  }}
                />
              </View>
            </View>
          ) : (
            <Press
              scale="row"
              onPress={() => {
                setBioDraft(bio);
                setEditingBio(true);
              }}
            >
              <Text style={[styles.bioText, !bio && { color: colors.tertiary }]}>{bio || "Add a short bio about what you're listening to…"}</Text>
            </Press>
          )}
        </View>

        <AccountCard />

        {/* Range + stats strip */}
        <Animated.View entering={enterItem(1)}>
          <Heading
            title="Listening"
            right={
              <View style={styles.segment}>
                {RANGES.map((r) => {
                  const on = range === r.id;
                  return (
                    <Press
                      key={r.id}
                      scale="button"
                      haptic="select"
                      onPress={() => setRange(r.id)}
                      baseColor={on ? whiteAlpha(0.12) : "transparent"}
                      hoverColor={whiteAlpha(0.08)}
                      style={styles.segmentItem}
                    >
                      <Text style={[styles.segmentText, on && { color: colors.text }]}>{t(r.label)}</Text>
                    </Press>
                  );
                })}
              </View>
            }
          />
          <View style={styles.stats}>
            {stats.map((s) => (
              <View key={s.label} style={styles.stat}>
                <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
                  {s.value}
                </Text>
                <Text style={styles.statLabel} numberOfLines={1}>
                  {s.label}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <AnthemCard />

        {/* Top Artists */}
        <Heading title={t("profile.topArtists")} />
        {shownArtists.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {shownArtists.map((artist) => (
              <ArtistCell key={artist.artist} artist={artist} onOpen={() => openArtist(artist)} />
            ))}
          </ScrollView>
        ) : (
          <Text style={[styles.empty, styles.pad]}>Your most-played artists will appear here automatically.</Text>
        )}

        {/* Top songs */}
        <Heading title={t("profile.topSongs")} right={hasData ? <Text style={styles.lineSub}>{duration(listening.totalMs, t)}</Text> : undefined} />
        <Card style={styles.listCard}>
          {shownTracks.length ? (
            <>
              {shownTracks.map(({ track, count }, i) => (
                <TrackLine key={track.id} rank={i + 1} track={track} count={count} onPlay={() => play(tracks.map((x) => x.track), i)} />
              ))}
              {tracks.length > FEW ? <TextLink label={allTracks ? t("common.showLess") : t("common.showAll")} onPress={() => setAllTracks(!allTracks)} style={styles.expand} /> : null}
            </>
          ) : (
            <Text style={[styles.empty, { padding: 16 }]}>Listen to songs for 30+ seconds to build your listening charts.</Text>
          )}
        </Card>

        {/* Playlists */}
        {shownPlaylists.length ? (
          <>
            <Heading title={pinned.length ? t("profile.pinned") : "Your playlists"} right={<TextLink label="View all" onPress={() => router.navigate("/library" as never)} />} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
              {shownPlaylists.map((playlist) => (
                <Press key={playlist.id} scale="tile" haptic="select" onPress={() => router.push(`/playlist/${playlist.id}`)} style={{ width: 128 }}>
                  <View style={styles.playlistCover}>
                    <PlaylistCover playlist={playlist} size={128} />
                  </View>
                  <Text style={[styles.lineTitle, { marginTop: 8 }]} numberOfLines={1}>
                    {playlist.name}
                  </Text>
                  <Text style={styles.lineSub} numberOfLines={1}>
                    {t("common.songs", { count: playlist.tracks.length })}
                  </Text>
                </Press>
              ))}
            </ScrollView>
          </>
        ) : null}

        {/* Recently played */}
        <Heading title={t("home.recent")} />
        <Card style={styles.listCard}>
          {recent.length ? (
            recent.slice(0, 8).map((track, i) => <TrackLine key={`${track.id}-${i}`} rank={i + 1} track={track} onPlay={() => play(recent, i)} />)
          ) : (
            <Text style={[styles.empty, { padding: 16 }]}>Songs you play will appear here.</Text>
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  card: { borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: HAIRLINE, padding: 14 },
  section: { marginHorizontal: 16, marginTop: 16, gap: 10 },
  listCard: { marginHorizontal: 16, padding: 6 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, marginTop: 26, marginBottom: 12 },
  headingText: { fontSize: 18, fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  eyebrow: { fontSize: 10.5, fontWeight: "700", letterSpacing: 1.2, color: colors.tertiary },
  banner: { height: 140, marginHorizontal: 16, borderRadius: 16, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: HAIRLINE },
  identity: { paddingHorizontal: 16, marginTop: -42 },
  avatarFrame: { alignSelf: "flex-start", marginLeft: 12, padding: 4, borderRadius: 26, backgroundColor: colors.bg },
  name: { fontSize: 26, fontWeight: "700", letterSpacing: -0.4, color: colors.text, marginTop: 10 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, height: 20, paddingHorizontal: 6, borderRadius: 6, borderWidth: 1, borderColor: HAIRLINE },
  chipText: { fontSize: 11, fontWeight: "500", color: colors.secondary },
  buttons: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  button: { height: 38, paddingHorizontal: 14, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  buttonPrimary: { backgroundColor: colors.accent },
  buttonGhost: { borderWidth: 1, borderColor: whiteAlpha(0.12) },
  buttonText: { fontSize: 13.5, fontWeight: "600", color: colors.text },
  bio: { paddingHorizontal: 16, marginTop: 14 },
  bioText: { fontSize: 13.5, lineHeight: 20, color: colors.secondary },
  bioInput: { minHeight: 76, borderRadius: 12, borderWidth: 1, borderColor: HAIRLINE, backgroundColor: colors.surface, color: colors.text, fontSize: 14, padding: 12, textAlignVertical: "top" },
  bioActions: { flexDirection: "row", gap: 8, marginTop: 8 },
  segment: { flexDirection: "row", padding: 3, borderRadius: 10, backgroundColor: whiteAlpha(0.04), borderWidth: 1, borderColor: HAIRLINE },
  segmentItem: { height: 26, paddingHorizontal: 10, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  segmentText: { fontSize: 12, fontWeight: "600", color: colors.secondary },
  stats: { flexDirection: "row", gap: 8, paddingHorizontal: 16 },
  stat: { flex: 1, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: HAIRLINE },
  statValue: { fontSize: 17, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
  statLabel: { fontSize: 10.5, fontWeight: "600", color: colors.tertiary, marginTop: 3 },
  anthemRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  anthemArt: { borderRadius: 12 },
  anthemTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2, color: colors.text },
  anthemPlay: { height: 36, paddingHorizontal: 14, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.accent },
  anthemPlayText: { fontSize: 13.5, fontWeight: "700", color: colors.bg },
  anthemActions: { flexDirection: "row", alignItems: "center", gap: 20 },
  pickShelf: { gap: 12, paddingTop: 4 },
  accountRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  accountMain: { fontSize: 15, fontWeight: "600", color: colors.text },
  shelf: { paddingHorizontal: 16, gap: 12 },
  pad: { paddingHorizontal: 16 },
  artistCell: { width: 104 },
  artistArt: { borderRadius: 12, marginBottom: 8 },
  playlistCover: { borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: HAIRLINE },
  line: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: 10 },
  rank: { width: 18, fontSize: 12, fontWeight: "500", color: colors.tertiary, textAlign: "center", fontVariant: ["tabular-nums"] },
  thumb: { borderRadius: 8 },
  lineText: { flex: 1, minWidth: 0 },
  lineTitle: { fontSize: 13, fontWeight: "600", color: colors.text },
  lineSub: { fontSize: 11.5, color: colors.tertiary, marginTop: 1 },
  count: { fontSize: 11.5, fontWeight: "500", color: colors.tertiary, fontVariant: ["tabular-nums"] },
  expand: { paddingHorizontal: 10, paddingVertical: 8, alignSelf: "flex-start" },
  empty: { fontSize: 13, color: colors.tertiary },
});
