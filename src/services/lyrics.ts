// LRCLIB Synced Lyrics + persistent local cache + Best Parts chorus detector (identical to Novcept-PC).
import type { LyricLine, LyricsData, PeakWindow, Track } from "../types/music";
import { getStringSync, setStringAsync } from "./storage";

const LRC_RE = /\[(\d+):(\d+(?:\.\d+)?)\](.*)/;
const LYRICS_STORAGE_KEY = "novcept.lyrics.v1";
const LYRICS_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const LYRICS_MAX_ENTRIES = 120;

interface CachedLyricsEntry {
  data: LyricsData;
  ts: number;
}

export function parseLrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const row of raw.split(/\r?\n/)) {
    const m = LRC_RE.exec(row.trim());
    if (!m) continue;
    const min = parseInt(m[1]!, 10);
    const sec = parseFloat(m[2]!);
    const text = m[3]!.trim();
    lines.push({ timeS: min * 60 + sec, text });
  }
  return lines.sort((a, b) => a.timeS - b.timeS);
}

export function findActiveLyricIndex(lines: LyricLine[], positionS: number, offsetS = 0): number {
  const t = positionS + 0.18 - offsetS;
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.timeS <= t) idx = i;
    else break;
  }
  return idx;
}

const lyricsCache = new Map<string, LyricsData>();
let diskLoaded = false;

function readDiskEntries(): Record<string, CachedLyricsEntry> {
  try {
    const raw = getStringSync(LYRICS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CachedLyricsEntry>) : {};
  } catch {
    return {};
  }
}

function hydrateDiskLyrics() {
  if (diskLoaded) return;
  diskLoaded = true;
  const entries = readDiskEntries();
  const now = Date.now();
  for (const [id, entry] of Object.entries(entries)) {
    if (entry?.data && now - (entry.ts || 0) < LYRICS_TTL_MS) {
      lyricsCache.set(id, entry.data);
    }
  }
}

function saveDiskLyric(id: string, data: LyricsData) {
  if (!data.synced?.length && !data.plain && !data.instrumental) return;
  try {
    const entries = readDiskEntries();
    entries[id] = { data, ts: Date.now() };
    const keys = Object.keys(entries);
    if (keys.length > LYRICS_MAX_ENTRIES) {
      keys.sort((a, b) => (entries[a]?.ts || 0) - (entries[b]?.ts || 0));
      for (const k of keys.slice(0, keys.length - LYRICS_MAX_ENTRIES)) delete entries[k];
    }
    void setStringAsync(LYRICS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

export async function loadTrackLyrics(track: Track): Promise<LyricsData> {
  hydrateDiskLyrics();
  if (lyricsCache.has(track.id)) return lyricsCache.get(track.id)!;

  let syncedLyrics: string | null = null;
  let plainLyrics: string | null = null;
  let instrumental = false;

  try {
    const params = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    if (track.durationS > 0) params.set("duration", String(Math.round(track.durationS)));
    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      syncedLyrics = data.syncedLyrics || null;
      plainLyrics = data.plainLyrics || null;
      instrumental = Boolean(data.instrumental);
    } else {
      const sRes = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${track.artist} ${track.title}`)}`,
      );
      if (sRes.ok) {
        const list = (await sRes.json()) as Array<{
          syncedLyrics?: string;
          plainLyrics?: string;
          instrumental?: boolean;
        }>;
        const best = list.find((item) => item.syncedLyrics) || list[0];
        if (best) {
          syncedLyrics = best.syncedLyrics || null;
          plainLyrics = best.plainLyrics || null;
          instrumental = Boolean(best.instrumental);
        }
      }
    }
  } catch {
    // ignore
  }

  const parsed: LyricsData = {
    synced: syncedLyrics ? parseLrc(syncedLyrics) : null,
    plain: plainLyrics,
    instrumental,
  };
  lyricsCache.set(track.id, parsed);
  saveDiskLyric(track.id, parsed);
  return parsed;
}

function chorusFromLyrics(lines: LyricLine[], durationS: number): PeakWindow | null {
  const clean = lines.filter((l) => l.text.length >= 10 && l.timeS >= 18);
  if (clean.length < 8) return null;
  const counts = new Map<string, number[]>();
  for (const l of clean) {
    const key = l.text.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
    if (key.length < 8) continue;
    const arr = counts.get(key) ?? [];
    arr.push(l.timeS);
    counts.set(key, arr);
  }
  let bestStart = -1;
  let bestFreq = 1;
  for (const times of counts.values()) {
    if (times.length > bestFreq) {
      bestFreq = times.length;
      bestStart = times[0]!;
    }
  }
  if (bestStart > 0) {
    const start = Math.max(10, Math.round(bestStart - 2));
    const end = Math.min(Math.round(durationS - 3), start + 38);
    if (end - start >= 18) return { start, end, source: "chorus" };
  }
  return null;
}

const peakCache = new Map<string, PeakWindow>();

export async function detectBestPart(
  track: Track,
  durationS: number,
  lyrics?: LyricsData | null,
): Promise<PeakWindow> {
  if (peakCache.has(track.id)) return peakCache.get(track.id)!;
  const dur = durationS || track.durationS || 180;
  if (dur <= 48) {
    const p: PeakWindow = { start: 0, end: Math.round(dur), source: "fallback" };
    peakCache.set(track.id, p);
    return p;
  }

  if (lyrics?.synced?.length) {
    const chorus = chorusFromLyrics(lyrics.synced, dur);
    if (chorus) {
      peakCache.set(track.id, chorus);
      return chorus;
    }
  }

  const start = Math.round(Math.min(dur * 0.34, Math.max(24, dur * 0.28)));
  const end = Math.min(Math.round(dur - 4), start + 38);
  const fallback: PeakWindow = { start, end, source: "fallback" };
  peakCache.set(track.id, fallback);
  return fallback;
}
