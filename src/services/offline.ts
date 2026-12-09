// On-device Offline Downloads & Smart Audio Cache using Expo SDK 58 expo-file-system.
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import type { CachedTrackEntry, DownloadedTrackEntry, Track } from "../types/music";
import { getStringSync, setStringSync } from "./storage";
import { resolveTrackStream } from "./stream";

const DL_META_KEY = "novcept.mobile.downloads.v1";
const CACHE_META_KEY = "novcept.mobile.cache.v1";

function safeId(id: string): string {
  return String(id).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

function getDownloadsDir(): Directory {
  const dir = new Directory(Paths.document, "novcept-downloads");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function getCacheDir(): Directory {
  const dir = new Directory(Paths.cache, "novcept-cache");
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

function readMeta<T>(key: string): Record<string, T> {
  try {
    const raw = getStringSync(key);
    return raw ? (JSON.parse(raw) as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeMeta<T>(key: string, data: Record<string, T>) {
  setStringSync(key, JSON.stringify(data));
}

export function getOfflineUri(trackId: string): string | null {
  if (Platform.OS === "web") return null;
  const key = safeId(trackId);
  const dlFile = new File(getDownloadsDir(), `${key}.m4a`);
  if (dlFile.exists && (dlFile.size || 0) > 20_000) return dlFile.uri;
  const cacheFile = new File(getCacheDir(), `${key}.m4a`);
  if (cacheFile.exists && (cacheFile.size || 0) > 20_000) return cacheFile.uri;
  return null;
}

export async function listDownloadedTracks(): Promise<{ items: DownloadedTrackEntry[]; totalBytes: number }> {
  if (Platform.OS === "web") return { items: [], totalBytes: 0 };
  const dir = getDownloadsDir();
  const meta = readMeta<DownloadedTrackEntry>(DL_META_KEY);
  const items: DownloadedTrackEntry[] = [];
  let totalBytes = 0;
  let dirty = false;

  for (const [key, entry] of Object.entries(meta)) {
    const f = new File(dir, `${key}.m4a`);
    if (!f.exists) {
      delete meta[key];
      dirty = true;
      continue;
    }
    const bytes = f.size || entry.bytes || 0;
    totalBytes += bytes;
    items.push({ ...entry, bytes, fileUri: f.uri, downloadKey: key });
  }
  if (dirty) writeMeta(DL_META_KEY, meta);
  items.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  return { items, totalBytes };
}

export async function downloadTrackOffline(
  track: Track,
): Promise<{ ok: boolean; item?: DownloadedTrackEntry; error?: string }> {
  if (Platform.OS === "web") return { ok: false, error: "Downloads work on iPhone / native app" };
  try {
    const key = safeId(track.id);
    const dir = getDownloadsDir();
    const dest = new File(dir, `${key}.m4a`);

    // Fast path: if already cached locally, copy instantaneously (<5ms)
    const cached = new File(getCacheDir(), `${key}.m4a`);
    if (cached.exists && (cached.size || 0) > 20_000) {
      try {
        if (dest.exists) dest.delete();
        cached.copy(dest);
        const bytes = dest.size || cached.size || 0;
        const entry: DownloadedTrackEntry = {
          ...track,
          bytes,
          downloadedAt: Date.now(),
          downloadKey: key,
          fileUri: dest.uri,
        };
        const meta = readMeta<DownloadedTrackEntry>(DL_META_KEY);
        meta[key] = entry;
        writeMeta(DL_META_KEY, meta);
        return { ok: true, item: entry };
      } catch {
        // fall through to network download
      }
    }

    const stream = await resolveTrackStream(track);
    const headers: Record<string, string> = { Range: "bytes=0-" };
    if (stream.userAgent) headers["User-Agent"] = stream.userAgent;

    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Download timed out (25s)")), 25_000),
    );
    const downloaded = await Promise.race([
      File.downloadFileAsync(stream.url, dest, { idempotent: true, headers }),
      timeout,
    ]);

    const bytes = downloaded.size || 0;
    if (bytes < 20_000) {
      try {
        downloaded.delete();
      } catch {
        // ignore
      }
      return { ok: false, error: "Downloaded file was incomplete" };
    }
    const entry: DownloadedTrackEntry = {
      ...track,
      videoId: stream.videoId || track.videoId,
      durationS: track.durationS || Math.round(stream.durationS || 0),
      bytes,
      downloadedAt: Date.now(),
      downloadKey: key,
      fileUri: downloaded.uri,
    };
    const meta = readMeta<DownloadedTrackEntry>(DL_META_KEY);
    meta[key] = entry;
    writeMeta(DL_META_KEY, meta);
    return { ok: true, item: entry };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function deleteDownloadedTrack(downloadKey: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const meta = readMeta<DownloadedTrackEntry>(DL_META_KEY);
  const f = new File(getDownloadsDir(), `${downloadKey}.m4a`);
  try {
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
  delete meta[downloadKey];
  writeMeta(DL_META_KEY, meta);
  return true;
}

export async function clearDownloadedTracks(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const dir = getDownloadsDir();
  try {
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
  } catch {
    // ignore
  }
  writeMeta(DL_META_KEY, {});
  return true;
}

const activeCaching = new Set<string>();

export function backgroundCacheTrack(
  track: Track,
  streamUrl: string,
  userAgent: string | undefined,
  capMb: number,
  onDone?: () => void,
) {
  if (Platform.OS === "web") return;
  const key = safeId(track.id);
  const dir = getCacheDir();
  const dest = new File(dir, `${key}.m4a`);
  if (dest.exists || activeCaching.has(key)) return;
  activeCaching.add(key);

  void File.downloadFileAsync(streamUrl, dest, {
    idempotent: true,
    headers: userAgent ? { "User-Agent": userAgent } : undefined,
  })
    .then((downloaded) => {
      const bytes = downloaded.size || 0;
      if (bytes < 20_000) {
        try {
          downloaded.delete();
        } catch {
          // ignore
        }
        return;
      }
      const meta = readMeta<CachedTrackEntry>(CACHE_META_KEY);
      meta[key] = {
        ...track,
        bytes,
        cachedAt: Date.now(),
        cacheKey: key,
        fileUri: downloaded.uri,
      };
      // Enforce LRU cap
      const capBytes = Math.max(100, capMb || 500) * 1024 * 1024;
      const entries = Object.values(meta).sort((a, b) => (a.cachedAt || 0) - (b.cachedAt || 0));
      let total = entries.reduce((sum, e) => sum + (e.bytes || 0), 0);
      for (const e of entries) {
        if (total <= capBytes) break;
        if (e.cacheKey === key) continue;
        try {
          const old = new File(dir, `${e.cacheKey}.m4a`);
          if (old.exists) old.delete();
        } catch {
          // ignore
        }
        total -= e.bytes || 0;
        delete meta[e.cacheKey];
      }
      writeMeta(CACHE_META_KEY, meta);
      onDone?.();
    })
    .catch(() => {})
    .finally(() => activeCaching.delete(key));
}

export async function listCachedTracks(): Promise<{ items: CachedTrackEntry[]; totalBytes: number }> {
  if (Platform.OS === "web") return { items: [], totalBytes: 0 };
  const dir = getCacheDir();
  const meta = readMeta<CachedTrackEntry>(CACHE_META_KEY);
  const items: CachedTrackEntry[] = [];
  let totalBytes = 0;
  let dirty = false;

  for (const [key, entry] of Object.entries(meta)) {
    const f = new File(dir, `${key}.m4a`);
    if (!f.exists) {
      delete meta[key];
      dirty = true;
      continue;
    }
    const bytes = f.size || entry.bytes || 0;
    totalBytes += bytes;
    items.push({ ...entry, bytes, fileUri: f.uri, cacheKey: key });
  }
  if (dirty) writeMeta(CACHE_META_KEY, meta);
  items.sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0));
  return { items, totalBytes };
}

export async function deleteCachedTrack(cacheKey: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const meta = readMeta<CachedTrackEntry>(CACHE_META_KEY);
  const f = new File(getCacheDir(), `${cacheKey}.m4a`);
  try {
    if (f.exists) f.delete();
  } catch {
    // ignore
  }
  delete meta[cacheKey];
  writeMeta(CACHE_META_KEY, meta);
  return true;
}

export async function clearAudioCache(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const dir = getCacheDir();
  try {
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
  } catch {
    // ignore
  }
  writeMeta(CACHE_META_KEY, {});
  return true;
}
