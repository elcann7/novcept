import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import {
  Check,
  Clock,
  Disc3,
  Heart,
  ImagePlus,
  Music2,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, SectionHeader, SpringPressable, usePalette } from "../components/NovceptKit";
import { TrackRow } from "../components/TrackRow";
import { searchCatalog } from "../services/catalog";
import type { Artist, ProfileSectionKey, Track } from "../types/music";

const SECTION_LABELS: [ProfileSectionKey, string][] = [
  ["anthem", "Favorite song"],
  ["activity", "Listening activity"],
  ["topSongs", "Top tracks"],
  ["topArtists", "Artists"],
  ["playlists", "Playlists"],
  ["recent", "Recently played"],
];

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ProfileScreen() {
  const p = usePalette();
  const displayName = useAppStore((s) => s.displayName);
  const handle = useAppStore((s) => s.handle);
  const profileAvatar = useAppStore((s) => s.profileAvatar);
  const profileBanner = useAppStore((s) => s.profileBanner);
  const profileBio = useAppStore((s) => s.profileBio);
  const authUser = useAppStore((s) => s.authUser);
  const syncStatus = useAppStore((s) => s.syncStatus);
  const syncNow = useAppStore((s) => s.syncNow);
  const updateProfileAvatar = useAppStore((s) => s.updateProfileAvatar);
  const updateProfileBanner = useAppStore((s) => s.updateProfileBanner);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const setAuthModalOpen = useAppStore((s) => s.setAuthModalOpen);
  const playLog = useAppStore((s) => s.playLog);
  const recent = useAppStore((s) => s.recent);
  const liked = useAppStore((s) => s.liked);
  const playlists = useAppStore((s) => s.playlists);
  const playTracks = useAppStore((s) => s.playTracks);
  const navigate = useAppStore((s) => s.navigate);
  const pinnedTrack = useAppStore((s) => s.pinnedTrack);
  const pinnedArtists = useAppStore((s) => s.pinnedArtists);
  const profileSections = useAppStore((s) => s.profileSections);
  const setPinnedTrack = useAppStore((s) => s.setPinnedTrack);
  const setPinnedArtists = useAppStore((s) => s.setPinnedArtists);
  const toggleProfileSection = useAppStore((s) => s.toggleProfileSection);

  const [customizing, setCustomizing] = useState(false);
  const [pickQuery, setPickQuery] = useState("");
  const [pickResults, setPickResults] = useState<{ tracks: Track[]; artists: Artist[] }>({ tracks: [], artists: [] });
  const [range, setRange] = useState<"week" | "month" | "all">("month");
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(profileBio);

  useEffect(() => {
    const q = pickQuery.trim();
    if (!customizing || q.length < 2) {
      setPickResults({ tracks: [], artists: [] });
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      void searchCatalog(q)
        .then((r) => alive && setPickResults({ tracks: r.tracks.slice(0, 5), artists: r.artists.slice(0, 5) }))
        .catch(() => alive && setPickResults({ tracks: [], artists: [] }));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [pickQuery, customizing]);

  const pickAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      updateProfileAvatar(res.assets[0].uri);
    }
  };

  const pickBanner = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [16, 6],
      quality: 0.85,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      updateProfileBanner(res.assets[0].uri);
    }
  };

  const name = displayName || authUser?.name || "Novcept Listener";
  const initial = (name.trim()[0] || "N").toUpperCase();
  const backdropSrc = profileAvatar || recent[0]?.artwork || liked[0]?.artwork;

  const filteredLog = useMemo(() => {
    const now = Date.now();
    const cutoff = range === "week" ? now - 7 * 86400_000 : range === "month" ? now - 30 * 86400_000 : 0;
    return playLog.filter((e) => e.at >= cutoff);
  }, [playLog, range]);

  const stats = useMemo(() => {
    const totalMin = Math.round(
      filteredLog.reduce((acc, e) => acc + Math.min(e.playedMs || 0, Math.max(30, e.durationS || 240) * 1000), 0) /
        60_000,
    );
    const byTrack = new Map<string, { entry: (typeof filteredLog)[number]; count: number }>();
    const byArtist = new Map<string, { name: string; id?: string; artwork: string; count: number }>();
    for (const e of filteredLog) {
      const t = byTrack.get(e.trackId);
      if (t) t.count += 1;
      else byTrack.set(e.trackId, { entry: e, count: 1 });
      const key = e.artist.toLowerCase();
      const a = byArtist.get(key);
      if (a) a.count += 1;
      else byArtist.set(key, { name: e.artist, id: e.artistId, artwork: e.artwork, count: 1 });
    }
    return {
      totalMin,
      plays: filteredLog.length,
      uniqueArtists: byArtist.size,
      topSongs: [...byTrack.values()].sort((a, b) => b.count - a.count).slice(0, 6),
      topArtists: [...byArtist.values()].sort((a, b) => b.count - a.count).slice(0, 6),
    };
  }, [filteredLog]);

  const week = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() - (6 - i));
      return { ts: d.getTime(), label: DAY_LABELS[d.getDay()]!, min: 0, isToday: i === 6 };
    });
    for (const e of playLog) {
      const idx = days.findIndex((d) => e.at >= d.ts && e.at < d.ts + 86400_000);
      if (idx >= 0) {
        const clampedMs = Math.min(e.playedMs || 0, Math.max(30, e.durationS || 240) * 1000);
        days[idx]!.min += clampedMs / 60_000;
      }
    }
    const max = Math.max(...days.map((d) => d.min), 1);
    return { days: days.map((d) => ({ ...d, min: Math.round(d.min), raw: d.min })), max };
  }, [playLog]);

  const kpis = [
    { icon: Clock, label: "Listening time", value: `${stats.totalMin} min` },
    { icon: Music2, label: "Tracks played", value: String(stats.plays) },
    { icon: Disc3, label: "Artists explored", value: String(stats.uniqueArtists) },
    { icon: Heart, label: "Liked songs", value: String(liked.length) },
  ];

  const addFeaturedArtist = (a: Artist) => {
    if (pinnedArtists.some((x) => x.id === a.id || x.name.toLowerCase() === a.name.toLowerCase())) return;
    setPinnedArtists([...pinnedArtists, a]);
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.container}
    >
      {/* Banner */}
      <View style={[styles.banner, { backgroundColor: p.surface, borderColor: p.line }]}>
        {profileBanner ? (
          <Image source={{ uri: profileBanner }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : backdropSrc ? (
          <Image
            source={{ uri: backdropSrc }}
            style={[StyleSheet.absoluteFill, { opacity: 0.4, transform: [{ scale: 1.2 }] }]}
            contentFit="cover"
            blurRadius={35}
          />
        ) : null}
        <LinearGradient
          colors={["transparent", "rgba(9,9,11,0.68)"]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.bannerBtns}>
          <Pressable onPress={() => void pickBanner()} style={styles.bannerPill}>
            <ImagePlus size={13} color="#fff" />
            <Text style={styles.bannerPillText}>Cover</Text>
          </Pressable>
          {profileBanner ? (
            <Pressable onPress={() => updateProfileBanner(null)} style={styles.bannerPill}>
              <X size={13} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Identity Row */}
      <View style={styles.identityWrap}>
        <Pressable
          onPress={() => void pickAvatar()}
          style={[styles.avatarBox, { backgroundColor: p.accent, borderColor: p.bg }]}
        >
          {profileAvatar ? (
            <Image source={{ uri: profileAvatar }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Text style={{ fontSize: 32, fontWeight: "800", color: p.ink }}>{initial}</Text>
          )}
        </Pressable>

        <View style={{ marginTop: 10 }}>
          <Text style={[styles.name, { color: p.text }]}>{name}</Text>
          <View style={styles.handleRow}>
            {handle ? <Text style={[styles.handle, { color: p.text2 }]}>{handle}</Text> : null}
            {authUser ? (
              <View style={[styles.badge, { borderColor: p.lineStrong }]}>
                <Check size={10} color={p.text2} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: p.text2 }}>novcept.com</Text>
              </View>
            ) : (
              <View style={[styles.badge, { borderColor: p.line }]}>
                <UserRound size={10} color={p.text3} />
                <Text style={{ fontSize: 11, fontWeight: "600", color: p.text3 }}>Local Profile</Text>
              </View>
            )}
          </View>
        </View>

        {/* Action buttons */}
        <View style={styles.actionRow}>
          <SpringPressable
            onPress={() => setAuthModalOpen(true)}
            haptic
            scaleTo={0.95}
            style={[styles.primaryBtn, { backgroundColor: p.accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: p.ink }]}>{authUser ? "Account" : "Sign In (PC Sync)"}</Text>
          </SpringPressable>
          {authUser ? (
            <SpringPressable
              disabled={syncStatus === "syncing"}
              haptic
              scaleTo={0.95}
              onPress={() => void syncNow(false)}
              style={[styles.ghostBtn, { borderColor: "rgba(255,255,255,0.12)" }]}
            >
              <RefreshCw size={14} color={p.text} />
              <Text style={[styles.ghostBtnText, { color: p.text }]}>
                {syncStatus === "syncing" ? "Syncing" : "Sync"}
              </Text>
            </SpringPressable>
          ) : null}
          <SpringPressable
            onPress={() => setCustomizing((v) => !v)}
            haptic
            scaleTo={0.95}
            style={[styles.ghostBtn, { borderColor: "rgba(255,255,255,0.12)" }]}
          >
            <SlidersHorizontal size={14} color={p.text} />
            <Text style={[styles.ghostBtnText, { color: p.text }]}>{customizing ? "Done" : "Edit"}</Text>
          </SpringPressable>
          {authUser && handle ? (
            <SpringPressable
              onPress={() => {
                const clean = handle.replace(/^@+/, "").trim().toLowerCase();
                if (!clean) return;
                const url = `https://novcept.com/@${clean}`;
                void Share.share({
                  title: `${name} on Novcept`,
                  message: `${name} (@${clean}) on Novcept\n${url}`,
                  url,
                });
              }}
              haptic
              scaleTo={0.92}
              style={[styles.iconGhostBtn, { borderColor: "rgba(255,255,255,0.12)" }]}
            >
              <Share2 size={15} color={p.text} />
            </SpringPressable>
          ) : null}
          <SpringPressable
            onPress={() => navigate({ name: "settings" })}
            haptic
            scaleTo={0.92}
            style={[styles.iconGhostBtn, { borderColor: "rgba(255,255,255,0.12)" }]}
          >
            <Settings size={15} color={p.text} />
          </SpringPressable>
        </View>

        {/* Bio */}
        <View style={{ marginTop: 14 }}>
          {editingBio ? (
            <View style={{ gap: 8 }}>
              <TextInput
                value={bioDraft}
                onChangeText={setBioDraft}
                multiline
                maxLength={200}
                placeholder="Add a short bio about what you're listening to…"
                placeholderTextColor={p.text3}
                style={[styles.bioInput, { color: p.text, borderColor: p.lineStrong }]}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  onPress={() => {
                    updateSettings({ profileBio: bioDraft.trim() });
                    setEditingBio(false);
                  }}
                  style={[styles.primaryBtn, { backgroundColor: p.accent, height: 34 }]}
                >
                  <Text style={[styles.primaryBtnText, { color: p.ink }]}>Save</Text>
                </Pressable>
                <Pressable
                  onPress={() => setEditingBio(false)}
                  style={[styles.ghostBtn, { borderColor: p.line, height: 34 }]}
                >
                  <Text style={[styles.ghostBtnText, { color: p.text }]}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => {
                setBioDraft(profileBio);
                setEditingBio(true);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Text style={{ fontSize: 13.5, color: profileBio ? p.text2 : p.text3, lineHeight: 20, flex: 1 }}>
                {profileBio || "Tap to add a short bio about what you're listening to…"}
              </Text>
              <Pencil size={12} color={p.text3} />
            </Pressable>
          )}
        </View>
      </View>

      {/* Customize Panel */}
      {customizing ? (
        <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line, marginBottom: 22 }]}>
          <Text style={[styles.cardTitle, { color: p.text, marginBottom: 10 }]}>Customize Profile</Text>

          <View style={[styles.searchRow, { borderColor: p.line }]}>
            <Search size={14} color={p.text3} />
            <TextInput
              value={pickQuery}
              onChangeText={setPickQuery}
              placeholder="Search anthem song or artist…"
              placeholderTextColor={p.text3}
              style={{ flex: 1, color: p.text, fontSize: 13.5 }}
            />
          </View>

          {pickResults.tracks.length > 0 ? (
            <View style={{ marginTop: 10, gap: 6 }}>
              <Text style={[styles.eyebrow, { color: p.text3 }]}>TAP TO PIN ANTHEM</Text>
              {pickResults.tracks.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => setPinnedTrack(t)}
                  style={styles.pickRow}
                >
                  <Artwork uri={t.artwork} size={36} radius={6} iconSize={14} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: p.text }}>
                      {t.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 11.5, color: p.text2 }}>
                      {t.artist}
                    </Text>
                  </View>
                  {pinnedTrack?.id === t.id ? <Check size={14} color={p.accent} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}

          {pickResults.artists.length > 0 ? (
            <View style={{ marginTop: 12 }}>
              <Text style={[styles.eyebrow, { color: p.text3, marginBottom: 8 }]}>TAP TO FEATURE ARTIST</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {pickResults.artists.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => addFeaturedArtist(a)}
                    style={[styles.artistPill, { borderColor: p.line }]}
                  >
                    <Artwork uri={a.artwork} size={22} radius={11} iconSize={10} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: p.text }}>{a.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {pinnedArtists.length > 0 ? (
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.eyebrow, { color: p.text3, marginBottom: 8 }]}>
                FEATURED ARTISTS ({pinnedArtists.length}/6)
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {pinnedArtists.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => setPinnedArtists(pinnedArtists.filter((x) => x.id !== a.id))}
                    style={[styles.artistPill, { borderColor: p.lineStrong }]}
                  >
                    <Artwork uri={a.artwork} size={22} radius={11} iconSize={10} />
                    <Text style={{ fontSize: 12.5, fontWeight: "600", color: p.text }}>{a.name}</Text>
                    <X size={12} color={p.text3} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <Text style={[styles.eyebrow, { color: p.text3, marginTop: 16, marginBottom: 8 }]}>VISIBLE SECTIONS</Text>
          <View style={[styles.switchGroup, { borderColor: p.line }]}>
            {SECTION_LABELS.map(([key, label], i) => (
              <View
                key={key}
                style={[styles.switchRow, i > 0 && { borderTopWidth: 1, borderTopColor: p.line }]}
              >
                <Text style={{ fontSize: 13.5, color: p.text }}>{label}</Text>
                <Switch
                  value={profileSections[key]}
                  onValueChange={() => toggleProfileSection(key)}
                  trackColor={{ false: "rgba(255,255,255,0.14)", true: p.accent }}
                  thumbColor={profileSections[key] ? p.ink : "#fff"}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Favorite Song (Anthem) */}
      {profileSections.anthem && pinnedTrack ? (
        <View style={[styles.anthemCard, { backgroundColor: p.surface, borderColor: p.line }]}>
          {pinnedTrack.artwork ? (
            <Image
              source={{ uri: pinnedTrack.artwork }}
              style={[StyleSheet.absoluteFill, { opacity: 0.2, transform: [{ scale: 1.2 }] }]}
              contentFit="cover"
              blurRadius={40}
            />
          ) : null}
          <Artwork uri={pinnedTrack.artwork} size={86} radius={11} iconSize={24} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.eyebrow, { color: p.text3 }]}>FAVORITE SONG</Text>
            <Text numberOfLines={1} style={{ fontSize: 19, fontWeight: "800", color: p.text, marginTop: 2 }}>
              {pinnedTrack.title}
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 13, color: p.text2, marginTop: 1 }}>
              {pinnedTrack.artist}
            </Text>
            <Pressable
              onPress={() => void playTracks([pinnedTrack], 0, { radio: true })}
              style={[styles.anthemPlay, { backgroundColor: p.accent }]}
            >
              <Play size={13} color={p.ink} fill={p.ink} style={{ marginLeft: 1 }} />
              <Text style={{ fontSize: 12.5, fontWeight: "700", color: p.ink }}>Play</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Featured Artists */}
      {profileSections.topArtists && pinnedArtists.length > 0 ? (
        <View style={{ marginBottom: 24 }}>
          <SectionHeader title="Favorite artists" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {pinnedArtists.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => navigate({ name: "artist", id: a.id, artist: a })}
                style={{ width: 88, alignItems: "center" }}
              >
                <Artwork uri={a.artwork} size={80} radius={40} iconSize={22} />
                <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: "600", color: p.text, marginTop: 6 }}>
                  {a.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Listening Range Header */}
      {profileSections.activity || profileSections.topSongs || profileSections.topArtists ? (
        <View style={styles.rangeHeader}>
          <Text style={[styles.sectionHeading, { color: p.text }]}>Listening</Text>
          <View style={[styles.segWrap, { borderColor: p.line }]}>
            {(
              [
                ["week", "Week"],
                ["month", "Month"],
                ["all", "All"],
              ] as const
            ).map(([k, label]) => (
              <Pressable
                key={k}
                onPress={() => setRange(k)}
                style={[styles.segBtn, range === k && { backgroundColor: "rgba(255,255,255,0.14)" }]}
              >
                <Text style={{ fontSize: 12, fontWeight: "600", color: range === k ? p.text : p.text2 }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* KPIs + Weekly Chart */}
      {profileSections.activity ? (
        <>
          <View style={styles.kpiGrid}>
            {kpis.map(({ icon: Icon, label, value }) => (
              <View key={label} style={[styles.kpiCard, { backgroundColor: "rgba(20, 20, 25, 0.56)", borderColor: "rgba(255,255,255,0.1)" }]}>
                <View style={styles.kpiTop}>
                  <Text style={{ fontSize: 11.5, fontWeight: "600", color: p.text2 }}>{label}</Text>
                  <Icon size={13} color={p.text2} />
                </View>
                <Text style={[styles.kpiVal, { color: p.text }]}>{value}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.card, { backgroundColor: "rgba(20, 20, 25, 0.56)", borderColor: "rgba(255,255,255,0.1)", marginBottom: 22 }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <Text style={[styles.cardTitle, { color: p.text }]}>Weekly activity</Text>
              <Text style={{ fontSize: 11.5, color: p.text2 }}>Minutes · last 7 days</Text>
            </View>
            <View style={styles.chartRow}>
              {week.days.map((d) => {
                const hPct = d.raw > 0 ? Math.max(12, Math.min(82, (d.raw / week.max) * 82)) : 0;
                return (
                  <View key={d.ts} style={styles.chartCol}>
                    <View style={styles.barWrap}>
                      {d.min > 0 ? (
                        <Text style={{ fontSize: 10.5, fontWeight: "700", color: p.text2, marginBottom: 4, fontVariant: ["tabular-nums"] }}>
                          {d.min}
                        </Text>
                      ) : null}
                      <View
                        style={[
                          styles.bar,
                          {
                            height: d.raw > 0 ? `${hPct}%` : 4,
                            backgroundColor:
                              d.raw > 0
                                ? d.isToday
                                  ? p.text
                                  : "rgba(245,245,247,0.48)"
                                : "rgba(255,255,255,0.1)",
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: d.isToday ? "700" : "500",
                        color: d.isToday ? p.text : p.text2,
                      }}
                    >
                      {d.label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </>
      ) : null}

      {/* Top Tracks */}
      {profileSections.topSongs ? (
        <View style={[styles.card, { backgroundColor: "rgba(20, 20, 25, 0.56)", borderColor: "rgba(255,255,255,0.1)", marginBottom: 20 }]}>
          <Text style={[styles.cardTitle, { color: p.text, marginBottom: 10 }]}>Top tracks</Text>
          {stats.topSongs.length === 0 ? (
            <Text style={{ fontSize: 13, color: p.text3, textAlign: "center", paddingVertical: 20 }}>
              Listen to songs for 25+ seconds to build your charts.
            </Text>
          ) : (
            <View style={{ gap: 4 }}>
              {stats.topSongs.map(({ entry, count }, i) => (
                <Pressable
                  key={entry.trackId}
                  onPress={() =>
                    void playTracks(
                      [
                        {
                          id: entry.trackId,
                          title: entry.title,
                          artist: entry.artist,
                          artistId: entry.artistId,
                          artwork: entry.artwork,
                          durationS: entry.durationS,
                        },
                      ],
                      0,
                      { radio: true },
                    )
                  }
                  style={styles.topSongRow}
                >
                  <Text style={{ width: 20, fontSize: 12, color: p.text3, fontVariant: ["tabular-nums"] }}>
                    {i + 1}
                  </Text>
                  <Artwork uri={entry.artwork} size={40} radius={7} iconSize={14} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: "600", color: p.text }}>
                      {entry.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 12, color: p.text2 }}>
                      {entry.artist}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 12, color: p.text3, fontVariant: ["tabular-nums"] }}>{count}×</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {/* Public Playlists */}
      {profileSections.playlists && playlists.length > 0 ? (
        <View style={{ marginBottom: 24 }}>
          <SectionHeader title="Public Playlists" actionLabel="View all" onAction={() => navigate({ name: "library" })} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {playlists.map((pl) => (
              <Pressable
                key={pl.id}
                onPress={() => navigate({ name: "playlist", id: pl.id })}
                style={[styles.miniPlCard, { backgroundColor: p.surface, borderColor: p.line }]}
              >
                <Artwork uri={pl.cover || pl.tracks[0]?.artwork} size={118} radius={9} iconSize={24} />
                <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: p.text, marginTop: 8 }}>
                  {pl.name}
                </Text>
                <Text style={{ fontSize: 11.5, color: p.text3, marginTop: 1 }}>{pl.tracks.length} songs</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Recently Played */}
      {profileSections.recent && recent.length > 0 ? (
        <View>
          <SectionHeader title="Recently played" />
          <View style={{ marginHorizontal: -10 }}>
            {recent.slice(0, 12).map((t, i) => (
              <TrackRow
                key={`${t.id}-${i}`}
                track={t}
                index={i}
                onPlay={() => void playTracks(recent, i, { radio: true })}
              />
            ))}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 130,
  },
  banner: {
    height: 164,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  bannerBtns: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    gap: 6,
  },
  bannerPill: {
    height: 30,
    paddingHorizontal: 11,
    borderRadius: 9,
    backgroundColor: "rgba(0,0,0,0.56)",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  bannerPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  identityWrap: {
    marginTop: -42,
    paddingHorizontal: 6,
    marginBottom: 22,
  },
  avatarBox: {
    width: 84,
    height: 84,
    borderRadius: 18,
    borderWidth: 4,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: 25,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  handleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 3,
    flexWrap: "wrap",
  },
  handle: {
    fontSize: 13.5,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    height: 21,
    borderRadius: 6,
    borderWidth: 1,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    flexWrap: "wrap",
  },
  primaryBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  ghostBtn: {
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  ghostBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  iconGhostBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  bioInput: {
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
    padding: 10,
    fontSize: 13.5,
    minHeight: 72,
    textAlignVertical: "top",
  },
  card: {
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.9,
  },
  searchRow: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  artistPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 4,
    paddingRight: 10,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.04)",
  },
  switchGroup: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  anthemCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 22,
  },
  anthemPlay: {
    alignSelf: "flex-start",
    marginTop: 10,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  rangeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: "800",
  },
  segWrap: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  segBtn: {
    paddingHorizontal: 11,
    height: 27,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 14,
  },
  kpiCard: {
    width: "48.3%",
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  kpiTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  kpiVal: {
    fontSize: 22,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    height: 118,
  },
  chartCol: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 5,
  },
  barWrap: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: 22,
    borderRadius: 7,
  },
  topSongRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  miniPlCard: {
    width: 138,
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
});
