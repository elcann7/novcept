import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  ArrowDownToLine,
  Check,
  Download,
  HardDriveDownload,
  Heart,
  Play,
  Plus,
  Search,
  Share2,
  Shuffle,
  Trash2,
  X,
} from "lucide-react-native";
import { useAppStore } from "../store/useAppStore";
import { Artwork, ScreenBackHeader, SectionHeader, usePalette } from "../components/NovceptKit";
import { TrackRow } from "../components/TrackRow";
import { PlayableCard } from "./HomeScreen";
import { fetchAlbumDetail, fetchArtistDetail, searchCatalog } from "../services/catalog";
import { formatBytes } from "../theme/tokens";
import type { Album, Artist, Track } from "../types/music";

function totalLength(tracks: Track[]): string {
  const sec = tracks.reduce((s, t) => s + (t.durationS || 0), 0);
  if (sec < 60) return "";
  const min = Math.round(sec / 60);
  return min >= 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : `${min} min`;
}

function songsMeta(tracks: Track[]): string {
  const n = tracks.length;
  const len = totalLength(tracks);
  return `${n} song${n === 1 ? "" : "s"}${len ? ` · ${len}` : ""}`;
}

function CollectionHero({
  cover,
  label,
  title,
  meta,
  round,
  actions,
}: {
  cover: React.ReactNode;
  label: string;
  title: string;
  meta?: string;
  round?: boolean;
  actions?: React.ReactNode;
}) {
  const p = usePalette();
  return (
    <View style={styles.hero}>
      <View
        style={[
          styles.heroCover,
          { borderRadius: round ? 88 : 14, borderColor: p.line },
        ]}
      >
        {cover}
      </View>
      <Text style={[styles.heroLabel, { color: p.text2 }]}>{label}</Text>
      <Text numberOfLines={2} style={[styles.heroTitle, { color: p.text }]}>
        {title}
      </Text>
      {meta ? <Text style={[styles.heroMeta, { color: p.text2 }]}>{meta}</Text> : null}
      {actions ? <View style={styles.heroActions}>{actions}</View> : null}
    </View>
  );
}

function PlayPill({ label = "Play", onPress, disabled }: { label?: string; onPress: () => void; disabled?: boolean }) {
  const p = usePalette();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[styles.playPill, { backgroundColor: p.accent, opacity: disabled ? 0.4 : 1 }]}
    >
      <Play size={16} color={p.ink} fill={p.ink} style={{ marginLeft: 1.5 }} />
      <Text style={{ fontSize: 14, fontWeight: "700", color: p.ink }}>{label}</Text>
    </Pressable>
  );
}

function RoundAction({
  onPress,
  disabled,
  danger,
  children,
}: {
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.roundAction,
        {
          backgroundColor: danger ? "rgba(229,72,77,0.22)" : "rgba(255,255,255,0.14)",
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

export function LikedScreen() {
  const p = usePalette();
  const liked = useAppStore((s) => s.liked);
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const downloadPlaylist = useAppStore((s) => s.downloadPlaylist);

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title="Liked Songs" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={
            <View style={styles.iconCover}>
              <Heart size={54} color="#fff" fill="#fff" />
            </View>
          }
          label="Collection"
          title="Liked Songs"
          meta={songsMeta(liked)}
          actions={
            <>
              <PlayPill disabled={!liked.length} onPress={() => void playTracks(liked, 0)} />
              <RoundAction
                disabled={!liked.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(liked, Math.floor(Math.random() * liked.length));
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
              <RoundAction disabled={!liked.length} onPress={() => void downloadPlaylist(liked)}>
                <Download size={18} color="#fff" />
              </RoundAction>
            </>
          }
        />

        {liked.length === 0 ? (
          <Text style={[styles.emptyText, { color: p.text3 }]}>
            Heart any song on PC or iPhone and it will appear here automatically.
          </Text>
        ) : (
          <View style={{ marginHorizontal: -10 }}>
            {liked.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} showIndex onPlay={() => void playTracks(liked, i)} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export function DownloadsScreen() {
  const p = usePalette();
  const downloadedTracks = useAppStore((s) => s.downloadedTracks);
  const downloadsBytes = useAppStore((s) => s.downloadsBytes);
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const removeDownload = useAppStore((s) => s.removeDownload);
  const clearDownloads = useAppStore((s) => s.clearDownloads);

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title="Downloads" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={
            <View style={styles.iconCover}>
              <ArrowDownToLine size={52} color="#fff" />
            </View>
          }
          label="Offline Library"
          title="Downloads"
          meta={`${downloadedTracks.length} songs · ${formatBytes(downloadsBytes)}`}
          actions={
            <>
              <PlayPill disabled={!downloadedTracks.length} onPress={() => void playTracks(downloadedTracks, 0)} />
              <RoundAction
                disabled={!downloadedTracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(downloadedTracks, Math.floor(Math.random() * downloadedTracks.length));
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
              <RoundAction danger disabled={!downloadedTracks.length} onPress={() => void clearDownloads()}>
                <Trash2 size={18} color="#ff8a8d" />
              </RoundAction>
            </>
          }
        />
        {downloadedTracks.length === 0 ? (
          <Text style={[styles.emptyText, { color: p.text3 }]}>
            Tap the download button on any track or playlist to listen offline.
          </Text>
        ) : (
          <View style={{ marginHorizontal: -10 }}>
            {downloadedTracks.map((t, i) => (
              <TrackRow
                key={t.downloadKey}
                track={t}
                index={i}
                showIndex
                onPlay={() => void playTracks(downloadedTracks, i)}
                onRemove={() => void removeDownload(t.downloadKey)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export function CachedScreen() {
  const p = usePalette();
  const cachedTracks = useAppStore((s) => s.cachedTracks);
  const cacheBytes = useAppStore((s) => s.cacheBytes);
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const deleteCached = useAppStore((s) => s.deleteCached);
  const clearCache = useAppStore((s) => s.clearCache);

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title="Cached Songs" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={
            <View style={styles.iconCover}>
              <HardDriveDownload size={52} color="#fff" />
            </View>
          }
          label="Smart Cache"
          title="Cached Songs"
          meta={`${cachedTracks.length} songs · ${formatBytes(cacheBytes)}`}
          actions={
            <>
              <PlayPill disabled={!cachedTracks.length} onPress={() => void playTracks(cachedTracks, 0)} />
              <RoundAction
                disabled={!cachedTracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(cachedTracks, Math.floor(Math.random() * cachedTracks.length));
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
              <RoundAction danger disabled={!cachedTracks.length} onPress={() => void clearCache()}>
                <Trash2 size={18} color="#ff8a8d" />
              </RoundAction>
            </>
          }
        />
        {cachedTracks.length === 0 ? (
          <Text style={[styles.emptyText, { color: p.text3 }]}>
            Liked and frequently played tracks cache automatically for instant replay.
          </Text>
        ) : (
          <View style={{ marginHorizontal: -10 }}>
            {cachedTracks.map((t, i) => (
              <TrackRow
                key={t.cacheKey}
                track={t}
                index={i}
                showIndex
                onPlay={() => void playTracks(cachedTracks, i)}
                onRemove={() => void deleteCached(t.cacheKey)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export function PlaylistScreen({ id }: { id: string }) {
  const p = usePalette();
  const playlist = useAppStore((s) => s.playlists.find((pl) => pl.id === id));
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const addTrackToPlaylist = useAppStore((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useAppStore((s) => s.removeTrackFromPlaylist);
  const deletePlaylist = useAppStore((s) => s.deletePlaylist);
  const downloadPlaylist = useAppStore((s) => s.downloadPlaylist);
  const sharePlaylist = useAppStore((s) => s.sharePlaylist);
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (!playlist || sharing) return;
    setSharing(true);
    try {
      const res = await sharePlaylist(playlist.id);
      if (res.ok && res.url) {
        await Share.share({
          title: playlist.name,
          message: `${playlist.name} — listen on Novcept\n${res.url}`,
          url: res.url,
        });
      }
    } finally {
      setSharing(false);
    }
  };

  const [addOpen, setAddOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Track[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const clean = q.trim();
    if (!addOpen || clean.length < 2) {
      setFound([]);
      setBusy(false);
      return;
    }
    let alive = true;
    setBusy(true);
    const t = setTimeout(() => {
      void searchCatalog(clean)
        .then((res) => alive && (setFound(res.tracks), setBusy(false)))
        .catch(() => alive && setBusy(false));
    }, 240);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q, addOpen]);

  if (!playlist) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenBackHeader title="Playlist" />
        <Text style={[styles.emptyText, { color: p.text3 }]}>Playlist not found.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title={playlist.name} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={<Artwork uri={playlist.cover || playlist.tracks[0]?.artwork} size={176} radius={14} iconSize={44} />}
          label={playlist.isPublic ? "Public Playlist" : "Playlist"}
          title={playlist.name}
          meta={`${songsMeta(playlist.tracks)}${playlist.description ? ` · ${playlist.description}` : ""}`}
          actions={
            <>
              <PlayPill disabled={!playlist.tracks.length} onPress={() => void playTracks(playlist.tracks, 0)} />
              <RoundAction
                disabled={!playlist.tracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(playlist.tracks, Math.floor(Math.random() * playlist.tracks.length));
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
              <RoundAction disabled={sharing} onPress={() => void handleShare()}>
                {sharing ? <ActivityIndicator size="small" color="#fff" /> : <Share2 size={17} color="#fff" />}
              </RoundAction>
              <RoundAction onPress={() => setAddOpen(true)}>
                <Plus size={19} color="#fff" />
              </RoundAction>
              <RoundAction disabled={!playlist.tracks.length} onPress={() => void downloadPlaylist(playlist.tracks)}>
                <Download size={18} color="#fff" />
              </RoundAction>
              <RoundAction danger onPress={() => deletePlaylist(playlist.id)}>
                <Trash2 size={17} color="#ff8a8d" />
              </RoundAction>
            </>
          }
        />

        {playlist.tracks.length === 0 ? (
          <View style={{ alignItems: "center", paddingVertical: 30 }}>
            <Text style={{ fontSize: 14, color: p.text3, marginBottom: 14 }}>This playlist is empty.</Text>
            <Pressable onPress={() => setAddOpen(true)} style={[styles.playPill, { backgroundColor: p.accent }]}>
              <Plus size={16} color={p.ink} />
              <Text style={{ fontSize: 13.5, fontWeight: "700", color: p.ink }}>Add songs</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ marginHorizontal: -10 }}>
            {playlist.tracks.map((t, i) => (
              <TrackRow
                key={`${t.id}-${i}`}
                track={t}
                index={i}
                showIndex
                onPlay={() => void playTracks(playlist.tracks, i)}
                onRemove={() => removeTrackFromPlaylist(playlist.id, i)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add Songs Modal */}
      <Modal visible={addOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAddOpen(false)}>
        <View style={{ flex: 1, backgroundColor: p.bg, padding: 18 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <Text style={{ fontSize: 19, fontWeight: "800", color: p.text }}>Add to {playlist.name}</Text>
            <Pressable onPress={() => setAddOpen(false)} hitSlop={10}>
              <X size={20} color={p.text2} />
            </Pressable>
          </View>
          <View style={[styles.addSearch, { borderColor: p.line }]}>
            <Search size={16} color={p.text3} />
            <TextInput
              value={q}
              onChangeText={setQ}
              autoFocus
              placeholder="Search songs to add…"
              placeholderTextColor={p.text3}
              style={{ flex: 1, color: p.text, fontSize: 15 }}
            />
          </View>
          {busy ? <ActivityIndicator size="small" color={p.text} style={{ marginVertical: 20 }} /> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40, gap: 6 }}>
            {found.map((t) => {
              const has = playlist.tracks.some((x) => x.id === t.id);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => !has && addTrackToPlaylist(playlist.id, t)}
                  style={styles.addRow}
                >
                  <Artwork uri={t.artwork} size={44} radius={7} iconSize={16} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: "600", color: p.text }}>
                      {t.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 12.5, color: p.text2 }}>
                      {t.artist}
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: has ? p.accent : "rgba(255,255,255,0.1)",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {has ? <Check size={15} color={p.ink} /> : <Plus size={15} color={p.text} />}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

export function MixScreen({ id }: { id: string }) {
  const p = usePalette();
  const mix = useAppStore((s) => s.mixes.find((m) => m.id === id));
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);

  if (!mix) {
    return (
      <View style={{ flex: 1 }}>
        <ScreenBackHeader title="Mix" />
        <Text style={[styles.emptyText, { color: p.text3 }]}>Mix unavailable.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title={mix.title} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={<Artwork uri={mix.tracks[0]?.artwork} size={176} radius={14} iconSize={44} />}
          label={`Made for you · ${mix.num}`}
          title={mix.title}
          meta={`${mix.subtitle} · ${songsMeta(mix.tracks)}`}
          actions={
            <>
              <PlayPill onPress={() => void playTracks(mix.tracks, 0, { radio: true })} />
              <RoundAction
                disabled={!mix.tracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(mix.tracks, Math.floor(Math.random() * mix.tracks.length), { radio: true });
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
            </>
          }
        />
        <View style={{ marginHorizontal: -10 }}>
          {mix.tracks.map((t, i) => (
            <TrackRow key={t.id} track={t} index={i} showIndex onPlay={() => void playTracks(mix.tracks, i, { radio: true })} />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

export function AlbumScreen({ id, fallback }: { id: string; fallback?: Album }) {
  const p = usePalette();
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const downloadPlaylist = useAppStore((s) => s.downloadPlaylist);
  const [data, setData] = useState<{ album: Album; tracks: Track[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void fetchAlbumDetail(id, fallback)
      .then((res) => alive && (setData(res), setLoading(false)))
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, fallback]);

  const album = data?.album || fallback;
  const tracks = data?.tracks || [];

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title={album?.title || "Album"} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          cover={<Artwork uri={album?.artwork} size={176} radius={14} iconSize={44} />}
          label="Album"
          title={album?.title || "Album"}
          meta={`${album?.artist || ""}${album?.releaseDate ? ` · ${album.releaseDate.slice(0, 4)}` : ""}${tracks.length ? ` · ${songsMeta(tracks)}` : ""}`}
          actions={
            <>
              <PlayPill disabled={!tracks.length} onPress={() => void playTracks(tracks, 0)} />
              <RoundAction
                disabled={!tracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(tracks, Math.floor(Math.random() * tracks.length));
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
              <RoundAction disabled={!tracks.length} onPress={() => void downloadPlaylist(tracks)}>
                <Download size={18} color="#fff" />
              </RoundAction>
            </>
          }
        />
        {loading ? (
          <ActivityIndicator size="large" color={p.text} style={{ marginVertical: 30 }} />
        ) : (
          <View style={{ marginHorizontal: -10 }}>
            {tracks.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} showIndex onPlay={() => void playTracks(tracks, i)} />
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

export function ArtistScreen({ id, fallback }: { id: string; fallback?: Artist }) {
  const p = usePalette();
  const playTracks = useAppStore((s) => s.playTracks);
  const setShuffle = useAppStore((s) => s.setShuffle);
  const navigate = useAppStore((s) => s.navigate);
  const [data, setData] = useState<{ artist: Artist; topTracks: Track[]; albums: Album[]; related: Artist[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void fetchArtistDetail(id, fallback)
      .then((res) => alive && (setData(res), setLoading(false)))
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, fallback]);

  const artist = data?.artist || fallback;
  const tracks = data?.topTracks || [];
  const albums = data?.albums || [];
  const related = data?.related || [];

  return (
    <View style={{ flex: 1 }}>
      <ScreenBackHeader title={artist?.name || "Artist"} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.container}
      >
        <CollectionHero
          round
          cover={<Artwork uri={artist?.artwork} size={176} radius={88} iconSize={44} />}
          label="Artist"
          title={artist?.name || "Artist"}
          meta={artist?.fans ? `${artist.fans.toLocaleString()} fans` : undefined}
          actions={
            <>
              <PlayPill disabled={!tracks.length} onPress={() => void playTracks(tracks, 0, { radio: true })} />
              <RoundAction
                disabled={!tracks.length}
                onPress={() => {
                  setShuffle(true);
                  void playTracks(tracks, Math.floor(Math.random() * tracks.length), { radio: true });
                }}
              >
                <Shuffle size={18} color="#fff" />
              </RoundAction>
            </>
          }
        />

        {loading ? (
          <ActivityIndicator size="large" color={p.text} style={{ marginVertical: 30 }} />
        ) : (
          <View style={{ gap: 26 }}>
            {tracks.length > 0 ? (
              <View>
                <SectionHeader title="Popular" />
                <View style={{ marginHorizontal: -10 }}>
                  {tracks.slice(0, 12).map((t, i) => (
                    <TrackRow
                      key={t.id}
                      track={t}
                      index={i}
                      showIndex
                      onPlay={() => void playTracks(tracks, i, { radio: true })}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            {albums.length > 0 ? (
              <View>
                <SectionHeader title="Discography" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {albums.slice(0, 16).map((alb) => (
                    <PlayableCard
                      key={alb.id}
                      cover={alb.artwork}
                      title={alb.title}
                      subtitle={alb.releaseDate ? alb.releaseDate.slice(0, 4) : "Album"}
                      onPress={() => navigate({ name: "album", id: alb.id, album: alb })}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {related.length > 0 ? (
              <View>
                <SectionHeader title="Fans also like" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {related.map((a) => (
                    <PlayableCard
                      key={a.id}
                      round
                      cover={a.artwork}
                      title={a.name}
                      subtitle="Artist"
                      onPress={() => navigate({ name: "artist", id: a.id, artist: a })}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 18,
    paddingBottom: 130,
  },
  hero: {
    alignItems: "center",
    marginBottom: 24,
    paddingTop: 6,
  },
  heroCover: {
    width: 176,
    height: 176,
    overflow: "hidden",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  iconCover: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroLabel: {
    fontSize: 12.5,
    fontWeight: "600",
    marginTop: 16,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.7,
    textAlign: "center",
    marginTop: 4,
  },
  heroMeta: {
    fontSize: 13.5,
    textAlign: "center",
    marginTop: 5,
  },
  heroActions: {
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
  roundAction: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  addSearch: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 6,
  },
});
