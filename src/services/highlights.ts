// Novcept "Best Parts" (Highlights) engine — finds each track's unique peak chorus/drop:
// Tier 1: YouTube "Most Replayed" heatmap (sliding 38s window over real listener replay curve)
// Tier 2: LRCLIB synced lyrics chorus detector (finds the most repeated lyric section's exact timestamp)
// Tier 3: Clean musical fallback when neither signal exists.
import type { Track } from "./types";
import { artistLine } from "./types";

export interface PeakWindow {
  start: number;
  end: number;
  source: "heatmap" | "chorus" | "estimate";
}

const cache = new Map<string, PeakWindow>();
const CLIP_SECONDS = 38;

function fallbackWindow(durationS: number): PeakWindow {
  if (!Number.isFinite(durationS) || durationS <= 55) {
    return { start: 0, end: Math.max(15, Math.floor(durationS || 38)), source: "estimate" };
  }
  const start = Math.round(durationS * 0.32);
  const end = Math.min(Math.floor(durationS - 3), start + CLIP_SECONDS);
  return { start, end, source: "estimate" };
}

/** Tier 1: YouTube Most Replayed sliding-window peak finder */
async function fromYouTubeHeatmap(videoId: string, durationS: number): Promise<PeakWindow | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const html = await res.text();

    const re = /"timeRangeStartMillis":(\d+)[^}]*?"markerDurationMillis":(\d+)[^}]*?"intensityScoreNormalized":([0-9.]+)/g;
    const markers: { startS: number; durS: number; score: number }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      markers.push({
        startS: Number(m[1]) / 1000,
        durS: Math.max(1, Number(m[2]) / 1000),
        score: Number(m[3]),
      });
    }
    if (markers.length < 10) return null;

    // Sliding window (~38s) maximizing total listener replay intensity, skipping initial 10s click spike
    let bestStart = -1;
    let bestSum = -1;
    for (let i = 0; i < markers.length; i++) {
      const s = markers[i]!.startS;
      if (s < 10) continue;
      let sum = 0;
      let count = 0;
      for (let j = i; j < markers.length; j++) {
        if (markers[j]!.startS - s > CLIP_SECONDS) break;
        sum += markers[j]!.score;
        count++;
      }
      const avg = count > 0 ? sum / count : 0;
      if (avg > bestSum) {
        bestSum = avg;
        bestStart = s;
      }
    }

    if (bestStart >= 10 && bestSum > 0.25) {
      const dur = durationS > 0 ? durationS : markers[markers.length - 1]!.startS + 10;
      const start = Math.max(8, Math.min(Math.floor(dur - 22), Math.floor(bestStart)));
      const end = Math.min(Math.floor(dur - 2), start + CLIP_SECONDS);
      return { start, end, source: "heatmap" };
    }
  } catch {
    // ignore network / CORS errors
  }
  return null;
}

/** Tier 2: Synced lyrics chorus detector via LRCLIB (detects exact repeated chorus timestamp) */
async function fromSyncedChorus(track: Track, durationS: number): Promise<PeakWindow | null> {
  try {
    const artist = artistLine(track.artists);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const url = `https://lrclib.net/api/search?track_name=${encodeURIComponent(track.title)}&artist_name=${encodeURIComponent(artist)}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const rows = (await res.json()) as { syncedLyrics?: string }[];
    const lrc = rows?.find((r) => typeof r.syncedLyrics === "string" && r.syncedLyrics.length > 80)?.syncedLyrics;
    if (!lrc) return null;

    const lines: { sec: number; norm: string }[] = [];
    for (const raw of lrc.split("\n")) {
      const match = /^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.+)$/.exec(raw.trim());
      if (!match) continue;
      const sec = Number(match[1]) * 60 + Number(match[2]);
      const norm = match[3]!.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u0400-\u04ff\s]/g, "").replace(/\s+/g, " ").trim();
      if (norm.length >= 6) lines.push({ sec, norm });
    }
    if (lines.length < 8) return null;

    // Count how many times each normalized line appears (chorus lines repeat 2-4x)
    const freq = new Map<string, number>();
    for (const l of lines) freq.set(l.norm, (freq.get(l.norm) ?? 0) + 1);

    // Find the 38-second lyric window with the highest density of repeated chorus lines
    let bestStart = -1;
    let bestScore = 0;
    for (let i = 0; i < lines.length; i++) {
      const startSec = lines[i]!.sec;
      if (startSec < 12) continue;
      let score = 0;
      for (let j = i; j < lines.length; j++) {
        if (lines[j]!.sec - startSec > CLIP_SECONDS) break;
        const c = freq.get(lines[j]!.norm) ?? 1;
        if (c >= 2) score += c;
      }
      if (score > bestScore) {
        bestScore = score;
        bestStart = startSec;
      }
    }

    if (bestStart >= 12 && bestScore >= 4) {
      const dur = durationS > 0 ? durationS : (lines[lines.length - 1]!.sec + 15);
      const start = Math.max(10, Math.min(Math.floor(dur - 22), Math.floor(bestStart) - 2));
      const end = Math.min(Math.floor(dur - 2), start + CLIP_SECONDS);
      return { start, end, source: "chorus" };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function getTrackHighlight(track: Track, durationS: number): Promise<PeakWindow> {
  const cached = cache.get(track.id);
  if (cached) return cached;

  const fallback = fallbackWindow(durationS);
  if (!track.id || typeof fetch === "undefined" || (durationS > 0 && durationS <= 55)) {
    cache.set(track.id, fallback);
    return fallback;
  }

  // Run YouTube Most Replayed heatmap and LRCLIB chorus detector in parallel; prefer real heatmap, then chorus
  const [heat, chorus] = await Promise.all([
    fromYouTubeHeatmap(track.id, durationS),
    fromSyncedChorus(track, durationS),
  ]);
  const result = heat ?? chorus ?? fallback;
  cache.set(track.id, result);
  return result;
}
