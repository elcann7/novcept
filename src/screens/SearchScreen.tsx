import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowLeft, Play, RefreshCw, Search, Shuffle, X } from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { searchCatalog } from "../services/catalog";
import { Artwork, Chip, SectionHeader, SpringPressable, usePalette } from "../components/NovceptKit";
import { TrackRow, useTrackActionSheet } from "../components/TrackRow";
import { PlayableCard } from "./HomeScreen";
import type { Album, Artist, Track } from "../types/music";

interface BrowseGenre {
  label: string;
  subtitle: string;
  queries: string[];
  colors: [string, string];
}

const BROWSE: BrowseGenre[] = [
  {
    label: "Pop",
    subtitle: "Fresh global pop, synth hooks & chart anthems",
    queries: ["pop hits 2025", "synth pop classics", "top global pop", "indie pop anthems", "dance pop hits"],
    colors: ["#5B2C6F", "#241332"],
  },
  {
    label: "Hip-hop",
    subtitle: "Modern rap, melodic trap & timeless bars",
    queries: ["hip hop hits 2025", "melodic trap", "rap anthems", "classic hip hop", "chill rap vibes"],
    colors: ["#8A3B24", "#2E150F"],
  },
  {
    label: "Azərbaycan",
    subtitle: "Yeni Azərbaycan hitləri, lirika və Bakı gecələri",
    queries: ["azərbaycan yeni mahnılar", "azərbaycan pop", "azərbaycan rap", "azərbaycan lirika", "bakı gecə mahnıları"],
    colors: ["#1C5A6E", "#0E2530"],
  },
  {
    label: "Türkçe pop",
    subtitle: "Türkçe pop, alternativ və nostalji hitlər",
    queries: ["türkçe pop 2025", "türkçe hit şarkılar", "türkçe alternatif", "türkçe 2000ler pop", "türkçe slow pop"],
    colors: ["#7A283B", "#2A1118"],
  },
  {
    label: "Electronic",
    subtitle: "House, melodic techno, synthwave & late-night club",
    queries: ["electronic dance hits", "melodic house", "synthwave retrowave", "deep house chill", "electro pop"],
    colors: ["#245A4A", "#10241E"],
  },
  {
    label: "Rock",
    subtitle: "Indie rock, alternative anthems & guitar classics",
    queries: ["indie rock anthems", "alternative rock hits", "classic rock essentials", "modern rock 2025", "post punk indie"],
    colors: ["#4A4E59", "#1B1D22"],
  },
  {
    label: "R&B",
    subtitle: "Smooth R&B, neo-soul & midnight vocals",
    queries: ["r&b hits 2025", "dark r&b vibes", "neo soul chill", "late night r&b", "modern soul vocals"],
    colors: ["#6B3A5C", "#251522"],
  },
  {
    label: "Chill",
    subtitle: "Lo-fi, ambient beats & calm late-night focus",
    queries: ["chill vibes music", "lo-fi beats study", "dream pop ambient", "late night drive music", "acoustic chill"],
    colors: ["#2C4A70", "#111D2D"],
  },
];

function shuffleList<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

export function SearchScreen() {
  const p = usePalette();
  const searchQuery = useAppStore((s) => s.searchQuery);
  const setSearchQuery = useAppStore((s) => s.setSearchQuery);
  const searchHistory = useAppStore((s) => s.searchHistory);
  const addSearchHistory = useAppStore((s) => s.addSearchHistory);
  const catalog = useAppStore((s) => s.catalog);
  const playTracks = useAppStore((s) => s.playTracks);
  const navigate = useAppStore((s) => s.navigate);
  const openTrackMenu = useTrackActionSheet();

  const [tab, setTab] = useState<"all" | "songs" | "albums" | "artists">("all");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{ tracks: Track[]; albums: Album[]; artists: Artist[] }>({
    tracks: [],
    albums: [],
    artists: [],
  });
  const [activeGenre, setActiveGenre] = useState<BrowseGenre | null>(null);
  const [genreLoading, setGenreLoading] = useState(false);
  const [genreData, setGenreData] = useState<{ tracks: Track[]; albums: Album[]; artists: Artist[] }>({
    tracks: [],
    albums: [],
    artists: [],
  });

  const loadGenre = useCallback((genre: BrowseGenre) => {
    setActiveGenre(genre);
    setGenreLoading(true);
    const picked = shuffleList(genre.queries).slice(0, 2);
    void Promise.all(picked.map((q) => searchCatalog(q).catch(() => ({ tracks: [], albums: [], artists: [] }))))
      .then((chunks) => {
        const seenT = new Set<string>();
        const seenA = new Set<string>();
        const seenAr = new Set<string>();
        const tracks: Track[] = [];
        const albums: Album[] = [];
        const artists: Artist[] = [];
        for (const c of chunks) {
          for (const t of c.tracks) {
            if (!seenT.has(t.id)) { seenT.add(t.id); tracks.push(t); }
          }
          for (const al of c.albums) {
            if (!seenA.has(al.id)) { seenA.add(al.id); albums.push(al); }
          }
          for (const ar of c.artists) {
            if (!seenAr.has(ar.id)) { seenAr.add(ar.id); artists.push(ar); }
          }
        }
        setGenreData({
          tracks: shuffleList(tracks).slice(0, 22),
          albums: shuffleList(albums).slice(0, 10),
          artists: shuffleList(artists).slice(0, 10),
        });
        setGenreLoading(false);
      })
      .catch(() => setGenreLoading(false));
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length >= 2 && activeGenre) {
      setActiveGenre(null);
    }
    if (q.length < 2) {
      setResults({ tracks: [], albums: [], artists: [] });
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchCatalog(q)
        .then((res) => {
          if (!alive) return;
          setResults(res);
          setLoading(false);
          addSearchHistory(q);
        })
        .catch(() => {
          if (alive) setLoading(false);
        });
    }, 260);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [searchQuery, addSearchHistory, activeGenre]);

  const hasQuery = searchQuery.trim().length >= 2;
  const topTrack = results.tracks[0];

  const pool = [
    ...(catalog?.topTracks || []),
    ...(catalog?.night || []),
    ...(catalog?.synth || []),
    ...(catalog?.indie || []),
    ...(catalog?.alt || []),
  ];
  const covers: string[] = [];
  for (const t of pool) {
    if (t.artwork && !covers.includes(t.artwork)) covers.push(t.artwork);
    if (covers.length >= BROWSE.length) break;
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.container}
    >
      <Text style={[styles.heading, { color: p.text }]}>Search</Text>

      {/* Search Bar */}
      <View style={[styles.searchBar, { backgroundColor: "rgba(255,255,255,0.08)", borderColor: p.line }]}>
        <Search size={17} color={p.text3} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Songs, artists, albums…"
          placeholderTextColor={p.text3}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.searchInput, { color: p.text }]}
        />
        {searchQuery.length > 0 ? (
          <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
            <X size={16} color={p.text2} />
          </Pressable>
        ) : null}
      </View>

      {!hasQuery && activeGenre ? (
        <View style={{ gap: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <SpringPressable
              onPress={() => setActiveGenre(null)}
              haptic
              scaleTo={0.94}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 13,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: "rgba(255,255,255,0.09)",
              }}
            >
              <ArrowLeft size={15} color={p.text} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: p.text }}>Browse</Text>
            </SpringPressable>

            <SpringPressable
              onPress={() => loadGenre(activeGenre)}
              haptic
              scaleTo={0.94}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 13,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: "rgba(255,255,255,0.09)",
              }}
            >
              <RefreshCw size={14} color={p.text} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: p.text }}>Refresh</Text>
            </SpringPressable>
          </View>

          <View style={{ borderRadius: 18, overflow: "hidden", padding: 18, gap: 6 }}>
            <LinearGradient
              colors={activeGenre.colors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 1.2, color: "rgba(255,255,255,0.68)", textTransform: "uppercase" }}>
              Genre
            </Text>
            <Text style={{ fontSize: 30, fontWeight: "800", letterSpacing: -0.7, color: "#fff" }}>
              {activeGenre.label}
            </Text>
            <Text style={{ fontSize: 13, color: "rgba(255,255,255,0.78)" }}>{activeGenre.subtitle}</Text>
            {genreData.tracks.length > 0 ? (
              <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                <SpringPressable
                  onPress={() => void playTracks(genreData.tracks, 0)}
                  haptic
                  scaleTo={0.95}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                    borderRadius: 999,
                    backgroundColor: "#fff",
                  }}
                >
                  <Play size={14} color="#0b0b0d" fill="#0b0b0d" />
                  <Text style={{ fontSize: 13.5, fontWeight: "700", color: "#0b0b0d" }}>Play</Text>
                </SpringPressable>
                <SpringPressable
                  onPress={() => void playTracks(shuffleList(genreData.tracks), 0)}
                  haptic
                  scaleTo={0.95}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    borderRadius: 999,
                    backgroundColor: "rgba(255,255,255,0.18)",
                  }}
                >
                  <Shuffle size={14} color="#fff" />
                  <Text style={{ fontSize: 13.5, fontWeight: "600", color: "#fff" }}>Shuffle</Text>
                </SpringPressable>
              </View>
            ) : null}
          </View>

          {genreLoading ? (
            <View style={{ paddingVertical: 44, alignItems: "center" }}>
              <ActivityIndicator size="large" color={p.text} />
            </View>
          ) : (
            <View style={{ gap: 24 }}>
              {genreData.tracks.length > 0 ? (
                <View>
                  <SectionHeader title={`Fresh in ${activeGenre.label}`} />
                  {genreData.tracks.map((t, i) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={i}
                      onPlay={() => void playTracks(genreData.tracks, i)}
                    />
                  ))}
                </View>
              ) : null}

              {genreData.artists.length > 0 ? (
                <View>
                  <SectionHeader title="Artists" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                    {genreData.artists.map((ar) => (
                      <PlayableCard
                        key={ar.id}
                        round
                        cover={ar.artwork}
                        title={ar.name}
                        subtitle="Artist"
                        onPress={() => navigate({ name: "artist", id: ar.id, artist: ar })}
                      />
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              {genreData.albums.length > 0 ? (
                <View>
                  <SectionHeader title="Albums" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                    {genreData.albums.map((al) => (
                      <PlayableCard
                        key={al.id}
                        cover={al.artwork}
                        title={al.title}
                        subtitle={al.artist}
                        onPress={() => navigate({ name: "album", id: al.id, album: al })}
                      />
                    ))}
                  </ScrollView>
                </View>
              ) : null}
            </View>
          )}
        </View>
      ) : !hasQuery ? (
        <>
          {searchHistory.length > 0 ? (
            <View style={{ marginBottom: 24 }}>
              <SectionHeader title="Recent searches" />
              <View style={styles.historyWrap}>
                {searchHistory.map((item) => (
                  <Chip key={item} label={item} onPress={() => setSearchQuery(item)} />
                ))}
              </View>
            </View>
          ) : null}

          <SectionHeader title="Browse" />
          <View style={styles.browseGrid}>
            {BROWSE.map((g, i) => (
              <SpringPressable
                key={g.label}
                onPress={() => loadGenre(g)}
                scaleTo={0.955}
                haptic
                style={styles.browseTile}
              >
                <LinearGradient colors={g.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                {covers[i] ? (
                  <View style={styles.browseTiltArt}>
                    <Artwork uri={covers[i]} size={72} radius={10} iconSize={20} />
                  </View>
                ) : null}
                <Text style={styles.browseLabel}>{g.label}</Text>
              </SpringPressable>
            ))}
          </View>
        </>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
            {(
              [
                ["all", "All"],
                ["songs", "Songs"],
                ["albums", "Albums"],
                ["artists", "Artists"],
              ] as const
            ).map(([k, label]) => (
              <Chip key={k} label={label} active={tab === k} onPress={() => setTab(k)} />
            ))}
          </ScrollView>

          {loading ? (
            <View style={{ paddingVertical: 48, alignItems: "center" }}>
              <ActivityIndicator size="large" color={p.text} />
            </View>
          ) : !results.tracks.length && !results.albums.length && !results.artists.length ? (
            <View style={{ paddingVertical: 56, alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "700", color: p.text }}>No results for “{searchQuery}”</Text>
              <Text style={{ fontSize: 13.5, color: p.text2, marginTop: 6 }}>Try another song, artist or album.</Text>
            </View>
          ) : (
            <View style={{ gap: 26 }}>
              {tab === "all" && topTrack ? (
                <View>
                  <SectionHeader title="Top result" />
                  <SpringPressable
                    onPress={() => void playTracks(results.tracks, 0, { radio: true })}
                    onLongPress={() => openTrackMenu(topTrack)}
                    scaleTo={0.975}
                    haptic
                    style={[styles.topResultCard, { backgroundColor: "rgba(255,255,255,0.1)", borderColor: "rgba(255,255,255,0.12)" }]}
                  >
                    <Artwork uri={topTrack.artwork} size={86} radius={11} iconSize={26} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={[styles.topResTitle, { color: p.text }]}>
                        {topTrack.title}
                      </Text>
                      <Text numberOfLines={1} style={[styles.topResSub, { color: p.text2 }]}>
                        {topTrack.artist} · Song
                      </Text>
                    </View>
                    <View style={[styles.topResPlay, { backgroundColor: p.accent }]}>
                      <Play size={18} color={p.ink} fill={p.ink} style={{ marginLeft: 2 }} />
                    </View>
                  </SpringPressable>
                </View>
              ) : null}

              {(tab === "all" || tab === "songs") && results.tracks.length > 0 ? (
                <View>
                  <SectionHeader title="Songs" />
                  <View style={{ marginHorizontal: -10 }}>
                    {(tab === "songs" ? results.tracks : results.tracks.slice(0, 8)).map((t, i) => (
                      <TrackRow
                        key={t.id}
                        track={t}
                        index={i}
                        onPlay={() => void playTracks(results.tracks, i, { radio: true })}
                      />
                    ))}
                  </View>
                </View>
              ) : null}

              {(tab === "all" || tab === "albums") && results.albums.length > 0 ? (
                <View>
                  <SectionHeader title="Albums" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                    {results.albums.map((alb) => (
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

              {(tab === "all" || tab === "artists") && results.artists.length > 0 ? (
                <View>
                  <SectionHeader title="Artists" />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                    {results.artists.map((art) => (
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
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 130,
  },
  heading: {
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: -0.9,
    marginBottom: 14,
  },
  searchBar: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 20,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: "500",
  },
  historyWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  browseGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  browseTile: {
    width: "48.2%",
    height: 104,
    borderRadius: 15,
    overflow: "hidden",
    justifyContent: "flex-start",
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  browseTiltArt: {
    position: "absolute",
    right: -10,
    bottom: -10,
    transform: [{ rotate: "16deg" }],
    opacity: 0.88,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  browseLabel: {
    fontSize: 17,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
    maxWidth: "74%",
  },
  tabRow: {
    gap: 8,
    marginBottom: 20,
  },
  topResultCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  topResTitle: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  topResSub: {
    fontSize: 13.5,
    marginTop: 3,
  },
  topResPlay: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
});
