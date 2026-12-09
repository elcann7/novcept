import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Pause, Play, RefreshCw, Settings, SlidersHorizontal } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, Chip, LiquidGlass, NovceptLogo, PulsingEqBars, SectionHeader, SpringPressable, usePalette } from "../components/NovceptKit";
import { useTrackActionSheet } from "../components/TrackRow";
import { deepenRgb, formatTime } from "../theme/tokens";
import { fetchArtistDetail } from "../services/catalog";
import type { Album, Mix, Track } from "../types/music";

const MOODS = [
  { id: "for-you", label: "For You" },
  { id: "late-night", label: "Late Night" },
  { id: "focus", label: "Focus" },
  { id: "chill", label: "Chill" },
  { id: "energetic", label: "Energetic" },
  { id: "melancholy", label: "Melancholy" },
];

function normTitle(t: string) {
  return t
    .toLowerCase()
    .replace(/\((?:[^)]*(?:deluxe|remaster|edition|version)[^)]*)\)/g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\s+-\s+(?:single|ep)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeAlbums(albums: Album[]): Album[] {
  const seen = new Set<string>();
  return albums.filter((a) => {
    const key = `${normTitle(a.title)}|${a.artist.toLowerCase().trim()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupeTracks(tracks: Track[]): Track[] {
  const ids = new Set<string>();
  const arts = new Set<string>();
  return tracks.filter((t) => {
    if (ids.has(t.id) || (t.artwork && arts.has(t.artwork))) return false;
    ids.add(t.id);
    if (t.artwork) arts.add(t.artwork);
    return true;
  });
}

function artistsTitle(tracks: Track[]): string {
  const names: string[] = [];
  for (const t of tracks) {
    const n = t.artist?.split(/,|&| feat.? /i)[0]?.trim();
    if (n && !names.includes(n)) names.push(n);
    if (names.length === 2) break;
  }
  return names.length ? `${names.join(", ")} and more` : "More to play";
}

function releaseLabel(date?: string) {
  if (!date) return "";
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date.slice(0, 4);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days >= 0 && days <= 6) return "This week";
  if (days > 6 && days <= 60) return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return String(d.getFullYear());
}

const releaseCache = new Map<string, Album[]>();

function useNewReleases(artistIds: string[]) {
  const key = artistIds.join(",");
  const [albums, setAlbums] = useState<Album[]>(() => releaseCache.get(key) ?? []);
  useEffect(() => {
    if (!artistIds.length) return;
    const cached = releaseCache.get(key);
    if (cached) {
      setAlbums(cached);
      return;
    }
    let alive = true;
    void Promise.allSettled(artistIds.map((id) => fetchArtistDetail(id))).then((results) => {
      const all: Album[] = [];
      results.forEach((r) => {
        if (r.status !== "fulfilled") return;
        const name = r.value.artist?.name || "";
        r.value.albums.slice(0, 5).forEach((a) =>
          all.push({ ...a, artist: !a.artist || /unknown/i.test(a.artist) ? name : a.artist }),
        );
      });
      const latest = dedupeAlbums(all.filter((a) => a.releaseDate))
        .sort((a, b) => (b.releaseDate || "").localeCompare(a.releaseDate || ""))
        .slice(0, 12);
      releaseCache.set(key, latest);
      if (alive) setAlbums(latest);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return albums;
}

export function PlayableCard({
  cover,
  title,
  subtitle,
  round,
  current,
  onPress,
  onLongPress,
}: {
  cover?: string;
  title: string;
  subtitle: string;
  round?: boolean;
  current?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const p = usePalette();
  return (
    <SpringPressable onPress={onPress} onLongPress={onLongPress} scaleTo={0.95} haptic style={styles.card}>
      <Artwork
        uri={cover}
        size={146}
        radius={round ? 73 : 12}
        iconSize={28}
        style={current ? { borderWidth: 2, borderColor: p.accent } : undefined}
      />
      <Text numberOfLines={1} style={[styles.cardTitle, { color: p.text, textAlign: round ? "center" : "left" }]}>
        {title}
      </Text>
      <Text numberOfLines={2} style={[styles.cardSub, { color: p.text2, textAlign: round ? "center" : "left" }]}>
        {subtitle}
      </Text>
    </SpringPressable>
  );
}

/** Apple Music-style tall MixCard (exact mirror of Novcept-PC HomeScreen MixCard). */
function MixCard({
  mix,
  onPress,
  onPlay,
}: {
  mix: Mix;
  onPress: () => void;
  onPlay: () => void;
}) {
  const art = mix.tracks[0]?.artwork;
  const rgb = deepenRgb(mix.rgb);

  return (
    <SpringPressable onPress={onPress} scaleTo={0.96} haptic style={styles.mixWrap}>
      <View style={styles.mixCard}>
        <View style={{ width: 196, height: 196 }}>
          <Artwork uri={art} size={196} radius={0} iconSize={34} />
          <LinearGradient colors={[`rgba(${rgb}, 0)`, `rgba(${rgb}, 1)`]} style={styles.mixGrad} />
          <SpringPressable
            scaleTo={0.86}
            haptic
            onPress={(e) => {
              e.stopPropagation();
              onPlay();
            }}
            style={styles.mixPlayBtn}
          >
            <Play size={16} color="#0B0B0D" fill="#0B0B0D" style={{ marginLeft: 1.5 }} />
          </SpringPressable>
        </View>
        <View style={[styles.mixFooter, { backgroundColor: `rgb(${rgb})` }]}>
          <Text numberOfLines={1} style={styles.mixTitle}>
            {mix.title}
          </Text>
          <Text numberOfLines={2} style={styles.mixSub}>
            {mix.subtitle}
          </Text>
        </View>
      </View>
    </SpringPressable>
  );
}

export function HomeScreen() {
  const p = usePalette();
  const catalog = useAppStore((s) => s.catalog);
  const mixes = useAppStore((s) => s.mixes);
  const catalogLoading = useAppStore((s) => s.catalogLoading);
  const catalogError = useAppStore((s) => s.catalogError);
  const loadCatalog = useAppStore((s) => s.loadCatalog);
  const syncNow = useAppStore((s) => s.syncNow);
  const authUser = useAppStore((s) => s.authUser);
  const profileAvatar = useAppStore((s) => s.profileAvatar);
  const displayName = useAppStore((s) => s.displayName);

  const playing = useAppStore((s) => s.playing);
  const current = useAppStore((s) => s.queue[s.queueIndex]);
  const togglePlay = useAppStore((s) => s.togglePlay);
  const waveMood = useAppStore((s) => s.waveMood);
  const waveBusy = useAppStore((s) => s.waveBusy);
  const bestParts = useAppStore((s) => s.bestParts);
  const startWave = useAppStore((s) => s.startWave);
  const setWaveModalOpen = useAppStore((s) => s.setWaveModalOpen);

  const recent = useAppStore((s) => s.recent);
  const liked = useAppStore((s) => s.liked);
  const disliked = useAppStore((s) => s.disliked);
  const playTracks = useAppStore((s) => s.playTracks);
  const navigate = useAppStore((s) => s.navigate);
  const setAuthModalOpen = useAppStore((s) => s.setAuthModalOpen);
  const openTrackMenu = useTrackActionSheet();

  const [refreshing, setRefreshing] = useState(false);

  const dislikedIds = useMemo(() => new Set(disliked.map((t) => t.id)), [disliked]);
  const quickPicks = useMemo(
    () => (catalog?.topTracks || []).filter((t) => !dislikedIds.has(t.id)).slice(0, 6),
    [catalog, dislikedIds],
  );
  const trendingTracks = useMemo(
    () => dedupeTracks((catalog?.topTracks || []).filter((t) => !dislikedIds.has(t.id)).slice(6, 28)).slice(0, 14),
    [catalog, dislikedIds],
  );
  const nocturnalTracks = useMemo(
    () =>
      dedupeTracks([...(catalog?.night || []).slice(0, 8), ...(catalog?.alt || []).slice(0, 8)])
        .filter((t) => !dislikedIds.has(t.id))
        .slice(0, 12),
    [catalog, dislikedIds],
  );
  const synthTracks = useMemo(
    () => dedupeTracks(catalog?.synth || []).filter((t) => !dislikedIds.has(t.id)),
    [catalog, dislikedIds],
  );
  const topAlbums = useMemo(() => dedupeAlbums(catalog?.topAlbums || []), [catalog]);
  const featured = current || recent[0] || liked[0] || catalog?.topTracks?.[0];

  const historyArtists = useMemo(() => {
    const names: string[] = [];
    const ids: string[] = [];
    for (const t of [...liked, ...recent]) {
      const n = t.artist?.trim();
      if (n && !names.includes(n)) names.push(n);
      if (t.artistId?.startsWith("dz-art-") && !ids.includes(t.artistId)) ids.push(t.artistId);
    }
    return { names, ids };
  }, [liked, recent]);

  const personalReleases = historyArtists.ids.length >= 2;
  const releaseArtistIds = useMemo(
    () =>
      (personalReleases ? historyArtists.ids : (catalog?.topArtists || []).map((a) => a.id))
        .filter((id) => id.startsWith("dz-art-"))
        .slice(0, 5),
    [personalReleases, historyArtists.ids, catalog],
  );
  const newReleases = useNewReleases(releaseArtistIds);

  const heroLine = current
    ? `Now playing ${current.title} · ${current.artist}`
    : historyArtists.names.length
      ? `From ${historyArtists.names.slice(0, 2).join(", ")} and more${bestParts ? " · best parts" : ""}`
      : `From today's charts${bestParts ? " · best parts" : ""}`;

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadCatalog(true), authUser ? syncNow(true) : Promise.resolve()]);
    setRefreshing(false);
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={p.text} />}
    >
      {/* Top Brand Header */}
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <NovceptLogo size={26} color={p.text} />
          <Text style={[styles.brandText, { color: p.text }]}>Novcept</Text>
        </View>
        <View style={styles.topActions}>
          <SpringPressable onPress={() => navigate({ name: "settings" })} haptic scaleTo={0.9}>
            <LiquidGlass interactive style={styles.topIconBtn}>
              <Settings size={17} color={p.text} />
            </LiquidGlass>
          </SpringPressable>
          <SpringPressable
            onPress={() => (authUser ? navigate({ name: "profile" }) : setAuthModalOpen(true))}
            haptic
            scaleTo={0.9}
            style={styles.avatarBtn}
          >
            {profileAvatar || authUser?.avatarUrl ? (
              <Artwork uri={profileAvatar || authUser?.avatarUrl} size={36} radius={18} iconSize={14} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: p.accent }]}>
                <Text style={{ fontSize: 13.5, fontWeight: "800", color: p.ink }}>
                  {(authUser?.name || displayName || "N").trim()[0]?.toUpperCase() || "N"}
                </Text>
              </View>
            )}
          </SpringPressable>
        </View>
      </View>

      {/* 1. Your Wave Hero */}
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <Artwork
            uri={featured?.artwork}
            size={128}
            radius={14}
            iconSize={34}
            style={{
              shadowColor: "#000",
              shadowOpacity: 0.55,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 12 },
            }}
          />
          <View style={styles.heroMeta}>
            <Text style={[styles.heroEyebrow, { color: p.text2 }]}>Personal station</Text>
            <Text style={[styles.heroTitle, { color: p.text }]}>Your Wave</Text>
            <Text numberOfLines={2} style={[styles.heroSub, { color: p.text2 }]}>
              {heroLine}
            </Text>
          </View>
        </View>

        <View style={styles.heroControls}>
          <SpringPressable
            disabled={waveBusy}
            haptic
            scaleTo={0.94}
            onPress={() => (playing ? togglePlay() : void startWave())}
            style={[styles.playPill, { backgroundColor: p.accent, opacity: waveBusy ? 0.7 : 1 }]}
          >
            {waveBusy ? (
              <ActivityIndicator size="small" color={p.ink} />
            ) : playing ? (
              <Pause size={17} color={p.ink} fill={p.ink} />
            ) : (
              <Play size={17} color={p.ink} fill={p.ink} style={{ marginLeft: 1.5 }} />
            )}
            <Text style={[styles.playPillText, { color: p.ink }]}>{playing ? "Pause" : "Play"}</Text>
          </SpringPressable>

          <SpringPressable onPress={() => setWaveModalOpen(true)} haptic scaleTo={0.9}>
            <LiquidGlass interactive style={styles.roundBtn}>
              <SlidersHorizontal size={17} color={p.text} />
            </LiquidGlass>
          </SpringPressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moodRow}>
          {MOODS.map((m) => (
            <Chip key={m.id} label={m.label} active={waveMood === m.id} onPress={() => void startWave(m.id)} />
          ))}
        </ScrollView>
      </View>

      {catalogError ? (
        <View style={[styles.errCard, { backgroundColor: "rgba(255,255,255,0.06)", borderColor: p.line }]}>
          <Text style={{ flex: 1, fontSize: 13, color: p.text2 }}>{catalogError}</Text>
          <Pressable onPress={() => void loadCatalog(true)} style={styles.retryBtn}>
            <RefreshCw size={13} color={p.text} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: p.text }}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* 2. Quick Picks */}
      {quickPicks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Quick picks"
            actionLabel="Play all"
            onAction={() => void playTracks(quickPicks, 0, { radio: true })}
          />
          <View style={{ gap: 2 }}>
            {quickPicks.map((t, idx) => {
              const isCur = current?.id === t.id;
              return (
                <SpringPressable
                  key={t.id}
                  onPress={() => void playTracks(quickPicks, idx, { radio: true })}
                  onLongPress={() => openTrackMenu(t)}
                  scaleTo={0.982}
                  style={[styles.qpRow, isCur && { backgroundColor: "rgba(255,255,255,0.13)" }]}
                >
                  <Artwork uri={t.artwork} size={46} radius={8} iconSize={16} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={[styles.qpTitle, { color: p.text }]}>
                      {t.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.qpArtist, { color: p.text2 }]}>
                      {t.artist}
                    </Text>
                  </View>
                  {isCur && playing ? (
                    <PulsingEqBars color={p.accent} />
                  ) : (
                    <Text style={[styles.qpDur, { color: p.text3 }]}>{t.durationS ? formatTime(t.durationS) : ""}</Text>
                  )}
                </SpringPressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* 3. Made for you (Colour MixCards) */}
      {mixes.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Made for you" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {mixes.map((mix) => (
              <MixCard
                key={mix.id}
                mix={mix}
                onPress={() => navigate({ name: "mix", id: mix.id })}
                onPlay={() => void playTracks(mix.tracks, 0, { radio: true })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 4. New releases */}
      {newReleases.length >= 2 ? (
        <View style={styles.section}>
          <SectionHeader title={personalReleases ? "New from artists you like" : "New from popular artists"} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {newReleases.map((alb) => (
              <PlayableCard
                key={alb.id}
                cover={alb.artwork}
                title={alb.title}
                subtitle={`${alb.artist} · ${releaseLabel(alb.releaseDate)}`}
                onPress={() => navigate({ name: "album", id: alb.id, album: alb })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 5. Popular right now */}
      {trendingTracks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Popular right now" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {trendingTracks.map((t, i) => (
              <PlayableCard
                key={t.id}
                cover={t.artwork}
                title={t.title}
                subtitle={t.artist}
                current={current?.id === t.id}
                onPress={() => void playTracks(trendingTracks, i, { radio: true })}
                onLongPress={() => openTrackMenu(t)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 6. Artist-titled shelf */}
      {nocturnalTracks.length >= 4 ? (
        <View style={styles.section}>
          <SectionHeader title={artistsTitle(nocturnalTracks)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {nocturnalTracks.map((t, i) => (
              <PlayableCard
                key={t.id}
                cover={t.artwork}
                title={t.title}
                subtitle={t.artist}
                current={current?.id === t.id}
                onPress={() => void playTracks(nocturnalTracks, i, { radio: true })}
                onLongPress={() => openTrackMenu(t)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 7. Top albums */}
      {topAlbums.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Top albums" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {topAlbums.map((alb) => (
              <PlayableCard
                key={alb.id}
                cover={alb.artwork}
                title={alb.title}
                subtitle={`${alb.artist}${alb.releaseDate ? ` · ${alb.releaseDate.slice(0, 4)}` : ""}`}
                onPress={() => navigate({ name: "album", id: alb.id, album: alb })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 8. Synth / second taste shelf */}
      {synthTracks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={artistsTitle(synthTracks)} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {synthTracks.map((t, i) => (
              <PlayableCard
                key={t.id}
                cover={t.artwork}
                title={t.title}
                subtitle={t.artist}
                current={current?.id === t.id}
                onPress={() => void playTracks(synthTracks, i, { radio: true })}
                onLongPress={() => openTrackMenu(t)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* 9. Featured artists */}
      {catalog?.topArtists?.length ? (
        <View style={styles.section}>
          <SectionHeader title="Featured artists" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
            {catalog.topArtists.map((art) => (
              <PlayableCard
                key={art.id}
                round
                cover={art.artwork}
                title={art.name}
                subtitle="Artist"
                onPress={() => navigate({ name: "artist", id: art.id, artist: art })}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {catalogLoading && !catalog ? (
        <View style={{ paddingVertical: 60, alignItems: "center" }}>
          <ActivityIndicator size="large" color={p.text} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 130,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  brandText: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  topIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: "hidden",
  },
  avatarFallback: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: {
    marginBottom: 28,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 16,
  },
  heroMeta: {
    flex: 1,
    minWidth: 0,
    paddingBottom: 2,
  },
  heroEyebrow: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  heroTitle: {
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: -1.1,
    lineHeight: 38,
    marginTop: 4,
  },
  heroSub: {
    fontSize: 13,
    marginTop: 6,
    lineHeight: 18,
  },
  heroControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 16,
  },
  playPill: {
    height: 44,
    paddingLeft: 18,
    paddingRight: 22,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  playPillText: {
    fontSize: 14.5,
    fontWeight: "700",
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  moodRow: {
    gap: 8,
    paddingTop: 14,
  },
  errCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 20,
  },
  retryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  section: {
    marginBottom: 28,
  },
  qpRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 10,
    marginHorizontal: -8,
  },
  qpTitle: {
    fontSize: 14.5,
    fontWeight: "600",
  },
  qpArtist: {
    fontSize: 12.5,
    marginTop: 2,
  },
  qpDur: {
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  shelf: {
    gap: 12,
    paddingRight: 18,
  },
  card: {
    width: 146,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 8,
  },
  cardSub: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 16,
  },
  mixWrap: {
    width: 196,
  },
  mixCard: {
    borderRadius: 14,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  mixGrad: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 60,
  },
  mixPlayBtn: {
    position: "absolute",
    right: 10,
    bottom: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  mixFooter: {
    height: 78,
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 12,
  },
  mixTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  mixSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.78)",
    marginTop: 3,
    lineHeight: 16,
  },
});
