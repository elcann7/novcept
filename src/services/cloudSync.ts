// Novcept Mobile <-> PC Cloud Sync (exact mirror of Novcept-PC/src/services/cloudSync.ts)
// Syncs: profile (display name, handle, bio, avatar, banner, anthem, featured artists, visible sections, taste),
// liked songs, playlists (+ covers & tracks), and listening history (playLog & recent).
import { File } from "expo-file-system";
import { supabase } from "./supabase";
import type { Artist, PlayLogEntry, Playlist, ProfileSections, SharedPlaylistData, ThemeSurface, Track } from "../types/music";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;

function hash128(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

const hex8 = (n: number) => n.toString(16).padStart(8, "0");

export function toUuid(input: string): string {
  if (UUID_RE.test(input)) return input.toLowerCase();
  const [a, b, c, d] = hash128(input);
  const all = hex8(a) + hex8(b) + hex8(c) + hex8(d);
  const variant = "89ab"[parseInt(all[16]!, 16) & 3]!;
  return `${all.slice(0, 8)}-${all.slice(8, 12)}-5${all.slice(13, 16)}-${variant}${all.slice(17, 20)}-${all.slice(20, 32)}`;
}

export const playlistCloudId = (localId: string) =>
  UUID_RE.test(localId) ? localId.toLowerCase() : toUuid(`playlist|${localId}`);

export const playClientId = (trackId: string, startedAt: number) => toUuid(`play|${trackId}|${startedAt}`);

function canSyncTrack(t: Track | null | undefined): t is Track {
  if (!t || !t.id || t.isLocal || t.localPath) return false;
  return t.id.length >= 1 && t.id.length <= 32;
}

function trackToRow(t: Track) {
  return {
    video_id: t.id,
    title: (t.title || "Untitled").slice(0, 500),
    artists: [{ name: t.artist || "Unknown", ...(t.artistId ? { id: t.artistId } : {}) }],
    album:
      t.album || t.albumId || t.videoId
        ? {
            ...(t.album ? { title: t.album } : {}),
            ...(t.albumId ? { id: t.albumId } : {}),
            ...(t.videoId ? { videoId: t.videoId } : {}),
          }
        : null,
    duration_ms: Math.max(0, Math.round((t.durationS || 0) * 1000)),
    square_art: t.artwork || null,
  };
}

interface TrackRow {
  video_id: string;
  title: string;
  artists: Array<{ name?: string; id?: string }> | null;
  album: { title?: string; name?: string; id?: string; videoId?: string } | null;
  duration_ms: number | null;
  square_art: string | null;
}

function rowToTrack(r: TrackRow): Track {
  const firstArtist = Array.isArray(r.artists) ? r.artists[0] : null;
  const artistNames = Array.isArray(r.artists)
    ? r.artists.map((a) => a?.name).filter(Boolean).join(", ")
    : "";
  const albumTitle = r.album?.title || r.album?.name || undefined;
  return {
    id: r.video_id,
    title: r.title || "Untitled",
    artist: artistNames || "Unknown",
    artistId: firstArtist?.id || undefined,
    album: albumTitle,
    albumId: r.album?.id || undefined,
    videoId: r.album?.videoId || (r.video_id.startsWith("yt-") ? r.video_id.slice(3) : undefined),
    artwork: r.square_art || "",
    durationS: Math.round((r.duration_ms || 0) / 1000),
  };
}

function sanitizeHandle(raw: string): string | null {
  const cleaned = raw.replace(/^@+/, "").toLowerCase().replace(/[^a-z0-9_.]/g, "").slice(0, 20);
  return HANDLE_RE.test(cleaned) ? cleaned : null;
}

async function uploadLocalImage(uid: string, fileNameBase: string, uri: string): Promise<string | null> {
  if (!supabase) return null;
  if (/^https?:\/\//i.test(uri)) return uri;
  try {
    let bytes: Uint8Array;
    let contentType = "image/jpeg";
    let ext = "jpg";

    if (uri.startsWith("file://")) {
      const file = new File(uri);
      bytes = await file.bytes();
      if (/\.png$/i.test(uri)) {
        contentType = "image/png";
        ext = "png";
      } else if (/\.webp$/i.test(uri)) {
        contentType = "image/webp";
        ext = "webp";
      }
    } else {
      const res = await fetch(uri);
      const buf = await res.arrayBuffer();
      bytes = new Uint8Array(buf);
    }

    const path = `${uid}/${fileNameBase}.${ext}`;
    const storage = supabase.storage.from("avatars");
    const { error } = await storage.upload(path, bytes, { contentType, upsert: true });
    if (error) return null;
    return `${storage.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  } catch {
    return null;
  }
}

export interface CloudSyncSnapshot {
  liked: Track[];
  tasteLiked: Track[];
  disliked: Track[];
  recent: Track[];
  playlists: Playlist[];
  playLog: PlayLogEntry[];
  displayName: string;
  handle: string;
  profileAvatar: string | null;
  profileBanner: string | null;
  profileBio: string;
  pinnedTrack: Track | null;
  pinnedArtists: Artist[];
  profileSections: ProfileSections;
  tasteGenres: string[];
  tasteArtists: string[];
  themeSurface: ThemeSurface;
  ambientGlow: number;
  waveDiscovery: "familiar" | "balanced" | "fresh";
  deletedLikes: Record<string, number>;
  deletedPlaylists: Record<string, number>;
  profileUpdatedAt: number;
  historyClearedAt: number;
}

export interface CloudSyncPatch {
  liked?: Track[];
  tasteLiked?: Track[];
  disliked?: Track[];
  recent?: Track[];
  playlists?: Playlist[];
  playLog?: PlayLogEntry[];
  displayName?: string;
  handle?: string;
  profileAvatar?: string | null;
  profileBanner?: string | null;
  profileBio?: string;
  pinnedTrack?: Track | null;
  pinnedArtists?: Artist[];
  profileSections?: ProfileSections;
  tasteGenres?: string[];
  tasteArtists?: string[];
  themeSurface?: ThemeSurface;
  ambientGlow?: number;
  waveDiscovery?: "familiar" | "balanced" | "fresh";
  clearDeletedLikes?: string[];
  clearDeletedPlaylists?: string[];
  historyClearedAt?: number;
}

interface NovceptExtMeta {
  updatedAt?: number;
  historyClearedAt?: number;
  bannerUrl?: string | null;
  pinnedTrack?: Track | null;
  pinnedArtists?: Artist[];
  profileSections?: Partial<ProfileSections>;
  tasteGenres?: string[];
  tasteArtists?: string[];
  tasteLiked?: Track[];
  disliked?: Track[];
  themeSurface?: ThemeSurface;
  ambientGlow?: number;
  waveDiscovery?: "familiar" | "balanced" | "fresh";
}

function compactSyncTrack(t: Track): Track {
  return {
    id: t.id,
    title: (t.title || "Untitled").slice(0, 120),
    artist: (t.artist || "Unknown").slice(0, 120),
    ...(t.artistId ? { artistId: t.artistId } : {}),
    artwork: t.artwork || "",
    durationS: t.durationS || 0,
  };
}

async function fetchTrackMap(ids: string[]): Promise<Map<string, Track>> {
  const map = new Map<string, Track>();
  if (!supabase || !ids.length) return map;
  const unique = [...new Set(ids.filter((id) => id && id.length <= 32))];
  for (let i = 0; i < unique.length; i += 100) {
    const { data } = await supabase.from("tracks").select("*").in("video_id", unique.slice(i, i + 100));
    for (const row of (data || []) as TrackRow[]) {
      map.set(row.video_id, rowToTrack(row));
    }
  }
  return map;
}

async function upsertTracks(tracks: Track[]) {
  if (!supabase) return;
  const byId = new Map<string, Track>();
  for (const t of tracks) {
    if (canSyncTrack(t) && !byId.has(t.id)) byId.set(t.id, t);
  }
  const rows = [...byId.values()].map(trackToRow);
  for (let i = 0; i < rows.length; i += 150) {
    await supabase.from("tracks").upsert(rows.slice(i, i + 150), { onConflict: "video_id" });
  }
}

let inFlight: Promise<{ ok: boolean; error?: string; patch?: CloudSyncPatch }> | null = null;

export async function clearCloudPlays(uid: string, clearedAt: number = Date.now()): Promise<void> {
  if (!supabase || !uid) return;
  try {
    await supabase.from("plays").delete().eq("user_id", uid);
  } catch {
    // ignore
  }
  try {
    const { data: userRes } = await supabase.auth.getUser();
    const prevExt = (userRes.user?.user_metadata?.novcept_ext || {}) as NovceptExtMeta;
    const nextClearedAt = Math.max(clearedAt, Number(prevExt.historyClearedAt || 0));
    await supabase.auth.updateUser({
      data: {
        novcept_ext: {
          ...prevExt,
          historyClearedAt: nextClearedAt,
        },
      },
    });
  } catch {
    // ignore
  }
}

export function runCloudSync(
  uid: string,
  snap: CloudSyncSnapshot,
): Promise<{ ok: boolean; error?: string; patch?: CloudSyncPatch }> {
  if (!supabase || !uid) return Promise.resolve({ ok: false, error: "Not signed in" });
  if (inFlight) return inFlight;

  inFlight = performSync(uid, snap)
    .catch((err) => ({ ok: false, error: err instanceof Error ? err.message : String(err) }))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

async function performSync(
  uid: string,
  snap: CloudSyncSnapshot,
): Promise<{ ok: boolean; error?: string; patch?: CloudSyncPatch }> {
  if (!supabase) return { ok: false, error: "Supabase not configured" };

  const patch: CloudSyncPatch = {};
  const nowMs = Date.now();

  // ── 1. PROFILE + AVATAR + BANNER + EXTENDED SHOWCASE ─────────────────────
  let avatarUrl = snap.profileAvatar;
  if (avatarUrl && !/^https?:\/\//i.test(avatarUrl)) {
    const uploaded = await uploadLocalImage(uid, "avatar", avatarUrl);
    if (uploaded) {
      avatarUrl = uploaded;
      patch.profileAvatar = uploaded;
    }
  }

  let bannerUrl = snap.profileBanner;
  if (bannerUrl && !/^https?:\/\//i.test(bannerUrl)) {
    const uploaded = await uploadLocalImage(uid, "banner", bannerUrl);
    if (uploaded) {
      bannerUrl = uploaded;
      patch.profileBanner = uploaded;
    }
  }

  const { data: remoteProfile } = await supabase
    .from("profiles")
    .select("handle,display_name,avatar_url,bio,updated_at")
    .eq("id", uid)
    .maybeSingle();

  const remoteProfileAt = remoteProfile?.updated_at ? Date.parse(remoteProfile.updated_at) : 0;
  const localProfileIsNewer = snap.profileUpdatedAt > remoteProfileAt;

  if (remoteProfile) {
    if (localProfileIsNewer) {
      const updateRow: Record<string, string | null> = {};
      if (snap.displayName.trim()) updateRow.display_name = snap.displayName.trim().slice(0, 40);
      if (snap.profileBio !== undefined) updateRow.bio = snap.profileBio.trim().slice(0, 200);
      if (avatarUrl && /^https?:\/\//i.test(avatarUrl)) updateRow.avatar_url = avatarUrl;
      else if (avatarUrl === null) updateRow.avatar_url = null;
      const cleanHandle = sanitizeHandle(snap.handle);
      if (cleanHandle && cleanHandle !== remoteProfile.handle) updateRow.handle = cleanHandle;

      if (Object.keys(updateRow).length > 0) {
        const { error: profErr } = await supabase.from("profiles").update(updateRow).eq("id", uid);
        if (profErr && profErr.code === "23505" && updateRow.handle) {
          delete updateRow.handle;
          if (Object.keys(updateRow).length > 0) {
            await supabase.from("profiles").update(updateRow).eq("id", uid);
          }
        }
      }
    } else {
      if (remoteProfile.display_name) patch.displayName = remoteProfile.display_name;
      if (remoteProfile.handle) patch.handle = `@${remoteProfile.handle}`;
      if (remoteProfile.bio !== null && remoteProfile.bio !== undefined) patch.profileBio = remoteProfile.bio;
      if (remoteProfile.avatar_url) patch.profileAvatar = remoteProfile.avatar_url;
    }
    if (!avatarUrl && remoteProfile.avatar_url) {
      patch.profileAvatar = remoteProfile.avatar_url;
    }
  }

  // Pull / push extended showcase & taste via user_metadata.novcept_ext
  const { data: userRes } = await supabase.auth.getUser();
  const remoteExt = (userRes.user?.user_metadata?.novcept_ext || {}) as NovceptExtMeta;
  const remoteExtAt = Number(remoteExt.updatedAt || 0);
  const remoteHistoryClearedAt = Number(remoteExt.historyClearedAt || 0);
  const localHistoryClearedAt = Number(snap.historyClearedAt || 0);
  const effectiveClearedAt = Math.max(localHistoryClearedAt, remoteHistoryClearedAt);

  if (effectiveClearedAt > localHistoryClearedAt) {
    patch.historyClearedAt = effectiveClearedAt;
  }

  let extWritten = false;
  if (snap.profileUpdatedAt > remoteExtAt) {
    const nextExt: NovceptExtMeta = {
      updatedAt: Math.max(snap.profileUpdatedAt, remoteExtAt + 1),
      historyClearedAt: effectiveClearedAt,
      bannerUrl: bannerUrl && /^https?:\/\//i.test(bannerUrl) ? bannerUrl : remoteExt.bannerUrl ?? null,
      pinnedTrack: snap.pinnedTrack && canSyncTrack(snap.pinnedTrack) ? snap.pinnedTrack : null,
      pinnedArtists: snap.pinnedArtists.slice(0, 6),
      profileSections: snap.profileSections,
      tasteGenres: snap.tasteGenres,
      tasteArtists: snap.tasteArtists,
      tasteLiked: snap.tasteLiked.filter(canSyncTrack).slice(0, 100).map(compactSyncTrack),
      disliked: snap.disliked.filter(canSyncTrack).slice(0, 100).map(compactSyncTrack),
      themeSurface: snap.themeSurface,
      ambientGlow: snap.ambientGlow,
      waveDiscovery: snap.waveDiscovery,
    };
    await supabase.auth.updateUser({ data: { novcept_ext: nextExt } });
    extWritten = true;
  } else if (remoteExtAt > 0) {
    if (remoteExt.bannerUrl !== undefined) patch.profileBanner = remoteExt.bannerUrl;
    if (remoteExt.pinnedTrack !== undefined) patch.pinnedTrack = remoteExt.pinnedTrack;
    if (Array.isArray(remoteExt.pinnedArtists)) patch.pinnedArtists = remoteExt.pinnedArtists;
    if (remoteExt.profileSections) {
      patch.profileSections = { ...snap.profileSections, ...remoteExt.profileSections };
    }
    if (Array.isArray(remoteExt.tasteGenres)) patch.tasteGenres = remoteExt.tasteGenres;
    if (Array.isArray(remoteExt.tasteArtists)) patch.tasteArtists = remoteExt.tasteArtists;
    if (Array.isArray(remoteExt.tasteLiked)) patch.tasteLiked = remoteExt.tasteLiked;
    if (Array.isArray(remoteExt.disliked)) patch.disliked = remoteExt.disliked;
    if (remoteExt.themeSurface) patch.themeSurface = remoteExt.themeSurface;
    if (typeof remoteExt.ambientGlow === "number") patch.ambientGlow = remoteExt.ambientGlow;
    if (remoteExt.waveDiscovery) patch.waveDiscovery = remoteExt.waveDiscovery;
  }

  if (localHistoryClearedAt > remoteHistoryClearedAt) {
    if (!extWritten) {
      await supabase.auth.updateUser({
        data: { novcept_ext: { ...remoteExt, historyClearedAt: effectiveClearedAt } },
      });
    }
    await supabase
      .from("plays")
      .delete()
      .eq("user_id", uid)
      .lte("started_at", new Date(effectiveClearedAt).toISOString());
  }

  // ── 2. LIKED SONGS ───────────────────────────────────────────────────────
  const { data: remoteLikesData } = await supabase
    .from("likes")
    .select("video_id,created_at,updated_at,deleted_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(1000);

  const remoteLikes = (remoteLikesData || []) as Array<{
    video_id: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>;
  const remoteLikeById = new Map(remoteLikes.map((r) => [r.video_id, r]));
  const localLikedById = new Map(snap.liked.filter(canSyncTrack).map((t) => [t.id, t]));

  const tracksToUpload: Track[] = [];
  const likesToUpsert: Array<{
    user_id: string;
    video_id: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }> = [];

  snap.liked.forEach((t, idx) => {
    if (!canSyncTrack(t)) return;
    if (snap.deletedLikes[t.id]) return;
    const rem = remoteLikeById.get(t.id);
    if (!rem) {
      const ts = new Date(nowMs - idx * 1000).toISOString();
      tracksToUpload.push(t);
      likesToUpsert.push({ user_id: uid, video_id: t.id, created_at: ts, updated_at: ts, deleted_at: null });
    }
  });

  const clearedDeletedLikes: string[] = [];
  for (const [trackId, at] of Object.entries(snap.deletedLikes)) {
    if (!trackId || trackId.length > 32) continue;
    const rem = remoteLikeById.get(trackId);
    if (rem && !rem.deleted_at) {
      const iso = new Date(at).toISOString();
      likesToUpsert.push({
        user_id: uid,
        video_id: trackId,
        created_at: rem.created_at,
        updated_at: iso,
        deleted_at: iso,
      });
    }
    clearedDeletedLikes.push(trackId);
  }

  const missingLikeIds = remoteLikes
    .filter((r) => !r.deleted_at && !localLikedById.has(r.video_id) && !snap.deletedLikes[r.video_id])
    .map((r) => r.video_id);
  const remoteDeletedIds = new Set(remoteLikes.filter((r) => Boolean(r.deleted_at)).map((r) => r.video_id));

  // ── 3. PLAYLISTS ─────────────────────────────────────────────────────────
  const { data: remotePlData } = await supabase
    .from("playlists")
    .select("*")
    .eq("owner_id", uid)
    .order("updated_at", { ascending: false })
    .limit(200);

  const remotePls = (remotePlData || []) as Array<{
    id: string;
    title: string;
    description: string | null;
    cover_url: string | null;
    is_public?: boolean;
    pinned: boolean;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>;

  const localPlByCloudId = new Map(snap.playlists.map((p) => [playlistCloudId(p.id), p]));
  const remotePlById = new Map(remotePls.map((p) => [p.id, p]));

  const remotePlsToPull: typeof remotePls = [];
  const localPlsToPush: Playlist[] = [];
  const dropLocalPlIds = new Set<string>();

  for (const rp of remotePls) {
    const lp = localPlByCloudId.get(rp.id);
    const rAt = Date.parse(rp.updated_at) || 0;
    if (rp.deleted_at) {
      if (lp && rAt >= lp.updatedAt) dropLocalPlIds.add(lp.id);
      else if (lp) localPlsToPush.push(lp);
    } else if (!lp) {
      if (!snap.deletedPlaylists[rp.id] || rAt > snap.deletedPlaylists[rp.id]!) {
        remotePlsToPull.push(rp);
      }
    } else if (rAt > lp.updatedAt + 1500) {
      remotePlsToPull.push(rp);
    } else if (lp.updatedAt > rAt + 1500) {
      localPlsToPush.push(lp);
    }
  }

  for (const lp of snap.playlists) {
    if (!remotePlById.has(playlistCloudId(lp.id))) localPlsToPush.push(lp);
  }

  const clearedDeletedPlaylists: string[] = [];
  for (const [cid, at] of Object.entries(snap.deletedPlaylists)) {
    const rp = remotePlById.get(cid);
    if (rp && !rp.deleted_at) {
      await supabase.rpc("sync_playlist", {
        p_playlist: {
          id: cid,
          title: rp.title || "-",
          updated_at: new Date(at).toISOString(),
          deleted_at: new Date(at).toISOString(),
        },
        p_tracks: [],
      });
    }
    clearedDeletedPlaylists.push(cid);
  }

  const updatedPlaylistCovers = new Map<string, string>();
  for (const pl of localPlsToPush) {
    const cid = playlistCloudId(pl.id);
    let coverUrl = pl.cover || pl.tracks[0]?.artwork || null;
    if (pl.cover && !/^https?:\/\//i.test(pl.cover)) {
      const uploaded = await uploadLocalImage(uid, `pl-${cid}`, pl.cover);
      if (uploaded) {
        coverUrl = uploaded;
        updatedPlaylistCovers.set(pl.id, uploaded);
      }
    }
    const syncable = pl.tracks.filter(canSyncTrack);
    await supabase.rpc("sync_playlist", {
      p_playlist: {
        id: cid,
        title: pl.name.slice(0, 120),
        description: pl.description || null,
        cover_url: coverUrl && /^https?:\/\//i.test(coverUrl) ? coverUrl : null,
        is_public: Boolean(pl.isPublic),
        pinned: Boolean(pl.pinned),
        created_at: new Date(pl.createdAt || nowMs).toISOString(),
        updated_at: new Date(pl.updatedAt || nowMs).toISOString(),
        deleted_at: null,
      },
      p_tracks: syncable.map((t) => ({
        ...trackToRow(t),
        added_at: new Date(pl.updatedAt || nowMs).toISOString(),
      })),
    });
  }

  const plItemsByPlId = new Map<string, Array<{ position: number; video_id: string }>>();
  const neededTrackIds = new Set<string>(missingLikeIds);
  if (remotePlsToPull.length) {
    const ids = remotePlsToPull.map((p) => p.id);
    const { data: itemsData } = await supabase
      .from("playlist_tracks")
      .select("playlist_id,position,video_id")
      .in("playlist_id", ids)
      .order("position", { ascending: true });
    for (const item of (itemsData || []) as Array<{ playlist_id: string; position: number; video_id: string }>) {
      const arr = plItemsByPlId.get(item.playlist_id) || [];
      arr.push({ position: item.position, video_id: item.video_id });
      plItemsByPlId.set(item.playlist_id, arr);
      neededTrackIds.add(item.video_id);
    }
  }

  // ── 4. PLAYS (ACCOUNT-LEVEL TRUTH) ───────────────────────────────────────
  const { data: remotePlaysData } = await supabase
    .from("plays")
    .select("client_id,video_id,started_at,listened_ms,skipped")
    .eq("user_id", uid)
    .order("started_at", { ascending: false })
    .limit(1000);

  const rawRemotePlays = (remotePlaysData || []) as Array<{
    client_id: string;
    video_id: string;
    started_at: string;
    listened_ms: number;
    skipped: boolean;
  }>;

  const staleRemoteExists = effectiveClearedAt > 0 && rawRemotePlays.some((r) => (Date.parse(r.started_at) || 0) <= effectiveClearedAt);
  if (staleRemoteExists) {
    await supabase
      .from("plays")
      .delete()
      .eq("user_id", uid)
      .lte("started_at", new Date(effectiveClearedAt).toISOString());
  }

  const remotePlays = effectiveClearedAt > 0
    ? rawRemotePlays.filter((r) => (Date.parse(r.started_at) || 0) > effectiveClearedAt)
    : rawRemotePlays;

  const keptLocalLog = effectiveClearedAt > 0
    ? snap.playLog.filter((e) => e.at > effectiveClearedAt)
    : snap.playLog;
  const localWasPruned = keptLocalLog.length !== snap.playLog.length || (effectiveClearedAt > localHistoryClearedAt && snap.recent.length > 0 && keptLocalLog.length === 0);

  const remotePlayByClientId = new Map(remotePlays.map((p) => [p.client_id, p]));
  const localPlayClientIds = new Set(keptLocalLog.map((p) => playClientId(p.trackId, p.at)));

  const playsToPush: PlayLogEntry[] = [];
  for (const e of keptLocalLog.slice(0, 1000)) {
    if (!e.trackId || e.trackId.length > 32) continue;
    const cid = playClientId(e.trackId, e.at);
    const maxMs = Math.max(30, e.durationS || 240) * 1000;
    const clampedMs = Math.min(Math.max(0, Math.round(e.playedMs || 0)), maxMs);
    if (clampedMs < 12_000) continue;
    const rem = remotePlayByClientId.get(cid);
    if (!rem || clampedMs > (rem.listened_ms || 0) + 4000) {
      playsToPush.push({ ...e, playedMs: clampedMs });
    }
  }

  for (const e of playsToPush) {
    tracksToUpload.push({
      id: e.trackId,
      title: e.title,
      artist: e.artist,
      artistId: e.artistId,
      artwork: e.artwork,
      durationS: e.durationS,
    });
  }

  const playsToPull = remotePlays.filter((r) => !localPlayClientIds.has(r.client_id));
  for (const r of playsToPull) neededTrackIds.add(r.video_id);

  if (tracksToUpload.length) await upsertTracks(tracksToUpload);
  if (likesToUpsert.length) {
    for (let i = 0; i < likesToUpsert.length; i += 150) {
      await supabase.from("likes").upsert(likesToUpsert.slice(i, i + 150), { onConflict: "user_id,video_id" });
    }
  }
  if (playsToPush.length) {
    const replaceIds = playsToPush
      .map((e) => playClientId(e.trackId, e.at))
      .filter((cid) => remotePlayByClientId.has(cid));
    for (let i = 0; i < replaceIds.length; i += 100) {
      await supabase.from("plays").delete().eq("user_id", uid).in("client_id", replaceIds.slice(i, i + 100));
    }
    const rows = playsToPush.map((e) => ({
      user_id: uid,
      client_id: playClientId(e.trackId, e.at),
      video_id: e.trackId,
      started_at: new Date(e.at).toISOString(),
      listened_ms: Math.max(0, Math.round(e.playedMs || 0)),
      skipped: false,
    }));
    for (let i = 0; i < rows.length; i += 200) {
      await supabase
        .from("plays")
        .upsert(rows.slice(i, i + 200), { onConflict: "user_id,client_id", ignoreDuplicates: true });
    }
  }

  const trackMap = await fetchTrackMap([...neededTrackIds]);

  if (missingLikeIds.length || remoteDeletedIds.size > 0) {
    const addedLikes = missingLikeIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t));
    const keptLocal = snap.liked.filter((t) => !remoteDeletedIds.has(t.id));
    if (addedLikes.length || keptLocal.length !== snap.liked.length) {
      const seen = new Set<string>();
      patch.liked = [...addedLikes, ...keptLocal].filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });
    }
  }

  if (remotePlsToPull.length || dropLocalPlIds.size || updatedPlaylistCovers.size) {
    const nextPlaylists = snap.playlists
      .filter((p) => !dropLocalPlIds.has(p.id))
      .map((p) => (updatedPlaylistCovers.has(p.id) ? { ...p, cover: updatedPlaylistCovers.get(p.id) } : p));

    for (const rp of remotePlsToPull) {
      const items = (plItemsByPlId.get(rp.id) || []).sort((a, b) => a.position - b.position);
      const tracks = items.map((it) => trackMap.get(it.video_id)).filter((t): t is Track => Boolean(t));
      const existingIdx = nextPlaylists.findIndex((p) => playlistCloudId(p.id) === rp.id);
      const built: Playlist = {
        id: existingIdx >= 0 ? nextPlaylists[existingIdx]!.id : rp.id,
        name: rp.title,
        description: rp.description || "",
        cover: rp.cover_url || undefined,
        tracks,
        pinned: Boolean(rp.pinned),
        isPublic: Boolean(rp.is_public),
        createdAt: Date.parse(rp.created_at) || nowMs,
        updatedAt: Date.parse(rp.updated_at) || nowMs,
      };
      if (existingIdx >= 0) nextPlaylists[existingIdx] = built;
      else nextPlaylists.unshift(built);
    }
    patch.playlists = nextPlaylists;
  }

  let updatedLocalPlayMs = false;
  const syncedLocalLog = keptLocalLog.map((e) => {
    const rem = remotePlayByClientId.get(playClientId(e.trackId, e.at));
    const maxMs = Math.max(30, e.durationS || 240) * 1000;
    const localMs = Math.min(e.playedMs || 0, maxMs);
    if (rem && (rem.listened_ms || 0) > localMs + 4000) {
      updatedLocalPlayMs = true;
      return { ...e, playedMs: Math.min(rem.listened_ms, maxMs) };
    }
    return localMs !== e.playedMs ? { ...e, playedMs: localMs } : e;
  });

  const existingKeys = new Set(syncedLocalLog.map((e) => `${e.trackId}|${Math.floor(e.at / 60_000)}`));
  const pulledLog: PlayLogEntry[] = [];
  for (const r of playsToPull) {
    if ((r.listened_ms || 0) < 12_000) continue;
    const t = trackMap.get(r.video_id);
    if (!t) continue;
    const at = Date.parse(r.started_at) || nowMs;
    if (effectiveClearedAt > 0 && at <= effectiveClearedAt) continue;
    const k = `${t.id}|${Math.floor(at / 60_000)}`;
    if (existingKeys.has(k)) continue;
    existingKeys.add(k);
    const maxMs = Math.max(30, t.durationS || 240) * 1000;
    pulledLog.push({
      trackId: t.id,
      title: t.title,
      artist: t.artist,
      artistId: t.artistId,
      artwork: t.artwork,
      durationS: t.durationS || 180,
      playedMs: Math.min(r.listened_ms || 30_000, maxMs),
      at,
    });
  }

  if (localWasPruned || updatedLocalPlayMs || pulledLog.length > 0) {
    const mergedLog = [...syncedLocalLog, ...pulledLog].sort((a, b) => b.at - a.at).slice(0, 1000);
    patch.playLog = mergedLog;

    const seen = new Set<string>();
    const nextRecent: Track[] = [];
    for (const e of mergedLog) {
      if (seen.has(e.trackId)) continue;
      seen.add(e.trackId);
      const existing = snap.recent.find((r) => r.id === e.trackId) || trackMap.get(e.trackId);
      nextRecent.push(
        existing || {
          id: e.trackId,
          title: e.title,
          artist: e.artist,
          artistId: e.artistId,
          artwork: e.artwork,
          durationS: e.durationS,
        },
      );
      if (nextRecent.length >= 60) break;
    }
    patch.recent = nextRecent;
  }

  if (clearedDeletedLikes.length) patch.clearDeletedLikes = clearedDeletedLikes;
  if (clearedDeletedPlaylists.length) patch.clearDeletedPlaylists = clearedDeletedPlaylists;

  return { ok: true, patch };
}

export async function publishPlaylistForShare(
  uid: string,
  pl: Playlist,
  makePublic = true,
): Promise<{ ok: boolean; cloudId?: string; shareUrl?: string; coverUrl?: string; error?: string }> {
  if (!supabase || !uid) return { ok: false, error: "Sign in to share playlists" };
  try {
    const cid = playlistCloudId(pl.id);
    const nowMs = Date.now();
    let coverUrl = pl.cover || pl.tracks[0]?.artwork || null;
    let uploadedCover: string | undefined;
    if (pl.cover && !/^https?:\/\//i.test(pl.cover)) {
      const uploaded = await uploadLocalImage(uid, `pl-${cid}`, pl.cover);
      if (uploaded) {
        coverUrl = uploaded;
        uploadedCover = uploaded;
      }
    }
    const syncable = pl.tracks.filter(canSyncTrack);
    const { error } = await supabase.rpc("sync_playlist", {
      p_playlist: {
        id: cid,
        title: pl.name.slice(0, 120),
        description: pl.description || null,
        cover_url: coverUrl && /^https?:\/\//i.test(coverUrl) ? coverUrl : null,
        is_public: makePublic,
        pinned: Boolean(pl.pinned),
        created_at: new Date(pl.createdAt || nowMs).toISOString(),
        updated_at: new Date(Math.max(pl.updatedAt || nowMs, nowMs)).toISOString(),
        deleted_at: null,
      },
      p_tracks: syncable.map((t) => ({
        ...trackToRow(t),
        added_at: new Date(nowMs).toISOString(),
      })),
    });
    if (error) return { ok: false, error: error.message };
    return {
      ok: true,
      cloudId: cid,
      shareUrl: `https://novcept.com/p/${cid}`,
      coverUrl: uploadedCover,
    };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function fetchPublicPlaylist(cloudId: string): Promise<SharedPlaylistData | null> {
  if (!supabase || !UUID_RE.test(cloudId)) return null;
  const id = cloudId.toLowerCase();
  const { data: pl } = await supabase
    .from("playlists")
    .select("id,owner_id,title,description,cover_url,updated_at,is_public,deleted_at")
    .eq("id", id)
    .eq("is_public", true)
    .is("deleted_at", null)
    .maybeSingle();
  if (!pl) return null;

  const [{ data: items }, { data: owner }] = await Promise.all([
    supabase
      .from("playlist_tracks")
      .select("position,video_id")
      .eq("playlist_id", id)
      .order("position", { ascending: true }),
    supabase
      .from("profiles")
      .select("handle,display_name,avatar_url")
      .eq("id", pl.owner_id)
      .maybeSingle(),
  ]);

  const orderedIds = ((items || []) as Array<{ position: number; video_id: string }>).map((it) => it.video_id);
  const trackMap = await fetchTrackMap(orderedIds);
  const tracks = orderedIds.map((vid) => trackMap.get(vid)).filter((t): t is Track => Boolean(t));

  return {
    id: pl.id,
    name: pl.title || "Untitled Playlist",
    description: pl.description || "",
    cover: pl.cover_url || tracks[0]?.artwork || undefined,
    tracks,
    ownerName: owner?.display_name || (owner?.handle ? `@${owner.handle}` : "Novcept Listener"),
    ownerHandle: owner?.handle ? `@${owner.handle}` : "",
    ownerAvatar: owner?.avatar_url || null,
    updatedAt: Date.parse(pl.updated_at) || Date.now(),
  };
}
