// synced lyrics from LRCLIB (lrclib.net): free, open, no key
import type { Track } from "./types";

export interface LyricLine {
  timeMs: number;
  text: string;
}

export interface Lyrics {
  synced: LyricLine[] | null;
  plain: string | null;
  instrumental: boolean;
  source: "lrclib";
}

interface LrclibRecord {
  trackName: string;
  artistName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

const BASE = "https://lrclib.net/api";
const HEADERS = { "Lrclib-Client": "Novcept (personal music player)" };
const cache = new Map<string, Promise<Lyrics | null>>();

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    // enhanced LRC also carries per-word <mm:ss.xx> stamps; drop them along with [..] tags
    const text = raw.replace(/\[[^\]]*\]|<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, "").replace(/\s{2,}/g, " ").trim();
    for (const stamp of stamps) {
      const fraction = stamp[3] ? Number(stamp[3].padEnd(3, "0").slice(0, 3)) : 0;
      lines.push({
        timeMs: (Number(stamp[1]) * 60 + Number(stamp[2])) * 1000 + fraction,
        text,
      });
    }
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

// youtube titles carry extras that lyric databases don't
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[([](official|lyrics?|audio|video|music video|mv|visualizer|hd|4k|remaster(ed)?)[^)\]]*[)\]]/gi, "")
    .replace(/\s*\(feat\.[^)]*\)/gi, "")
    .replace(/\s+ft\.?\s.*$/i, "")
    .trim();
}

function toLyrics(record: LrclibRecord): Lyrics {
  return {
    synced: record.syncedLyrics ? parseLrc(record.syncedLyrics) : null,
    plain: record.plainLyrics,
    instrumental: record.instrumental,
    source: "lrclib",
  };
}

async function fetchLyrics(track: Track): Promise<Lyrics | null> {
  const artist = track.artists[0]?.name ?? "";
  let title = cleanTitle(track.title);
  // "Artist - Title" uploads
  const dash = title.match(/^(.+?)\s+[-–]\s+(.+)$/);
  let artistName = artist;
  if (dash && dash[1].toLowerCase().includes(artist.toLowerCase().split(" ")[0] ?? "")) {
    title = dash[2];
  } else if (dash && !artist) {
    artistName = dash[1];
    title = dash[2];
  }
  const seconds = Math.round(track.durationMs / 1000);

  if (artistName && seconds > 0) {
    const query = new URLSearchParams({
      track_name: title,
      artist_name: artistName,
      duration: String(seconds),
    });
    const res = await fetch(`${BASE}/get?${query}`, { headers: HEADERS });
    if (res.ok) {
      const record = (await res.json()) as LrclibRecord;
      if (record.syncedLyrics || record.plainLyrics || record.instrumental)
        return toLyrics(record);
    }
  }

  const res = await fetch(
    `${BASE}/search?${new URLSearchParams({ q: `${artistName} ${title}`.trim() })}`,
    { headers: HEADERS },
  );
  if (!res.ok) return null;
  const results = (await res.json()) as LrclibRecord[];
  // prefer synced lyrics whose length matches the song within a few seconds
  const scored = results
    .map((record) => ({
      record,
      score:
        (record.syncedLyrics ? 2 : record.plainLyrics ? 1 : 0) -
        (seconds > 0 ? Math.min(2, Math.abs(record.duration - seconds) / 5) : 0),
    }))
    .filter((entry) => entry.record.syncedLyrics || entry.record.plainLyrics)
    .sort((a, b) => b.score - a.score);
  return scored[0] ? toLyrics(scored[0].record) : null;
}

export function lyricsFor(track: Track): Promise<Lyrics | null> {
  let pending = cache.get(track.id);
  if (!pending) {
    pending = fetchLyrics(track).catch(() => {
      cache.delete(track.id);
      return null;
    });
    cache.set(track.id, pending);
  }
  return pending;
}

/** index of the line that is being sung at `positionMs` */
export function activeLine(lines: LyricLine[], positionMs: number): number {
  let low = 0;
  let high = lines.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].timeMs <= positionMs) {
      found = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  return found;
}
