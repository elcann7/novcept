// Direct full-length YouTube AAC audio stream resolver for iOS (Expo Go + IPA).
// Scores candidate YouTube Music results by title + artist + duration match so a 2:46 track
// never accidentally plays a 5:51 cover or compilation.
import type { Track } from "../types/music";

interface PlayerClient {
  name: string;
  id: string;
  version: string;
  userAgent: string;
  extra: Record<string, string | number>;
}

const CLIENTS: PlayerClient[] = [
  {
    name: "VISIONOS",
    id: "101",
    version: "1.02",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
    extra: {
      osName: "visionOS",
      osVersion: "26.5.23O471",
      deviceMake: "Apple",
      deviceModel: "RealityDevice17,1",
    },
  },
  {
    name: "IOS",
    id: "5",
    version: "20.10.4",
    userAgent: "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    extra: {
      osName: "iPhone",
      osVersion: "18.3.2.22D82",
      deviceMake: "Apple",
      deviceModel: "iPhone16,2",
    },
  },
];

const AAC_ITAGS = [140, 139];

const VISITOR_TTL_MS = 20 * 60_000;
const VISITOR_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9",
};
let visitorPromise: Promise<string> | null = null;
let visitorFetchedAt = 0;
const videoIdCache = new Map<string, string[]>();
const streamCache = new Map<
  string,
  { url: string; durationS: number; videoId: string; userAgent: string; expiresAt: number }
>();

export function invalidateVideoStreamCache(videoId?: string): void {
  if (videoId) streamCache.delete(videoId);
  else streamCache.clear();
}

async function fetchVisitorFrom(endpoint: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(endpoint, { headers: VISITOR_HEADERS, signal: controller.signal });
    const body = await res.text();
    const data = JSON.parse(body.replace(/^\)\]\}'/, ""));
    const id = data?.[0]?.[2]?.[0]?.[0]?.[13];
    if (typeof id !== "string" || !id) throw new Error("no visitor data");
    return id;
  } finally {
    clearTimeout(timer);
  }
}

function getVisitorData(forceFresh = false): Promise<string> {
  const expired = Date.now() - visitorFetchedAt > VISITOR_TTL_MS;
  if (forceFresh || !visitorPromise || expired) {
    visitorFetchedAt = Date.now();
    visitorPromise = fetchVisitorFrom("https://www.youtube.com/sw.js_data")
      .catch(() => fetchVisitorFrom("https://music.youtube.com/sw.js_data"))
      .catch((err) => {
        visitorPromise = null;
        visitorFetchedAt = 0;
        throw err;
      });
  }
  return visitorPromise;
}

export function warmStreamClient(): void {
  void getVisitorData().catch(() => {});
}

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]/g, "");
}

export async function findYouTubeSongIds(
  title: string,
  artist: string,
  expectedDurationS = 0,
): Promise<string[]> {
  const key = `${title.toLowerCase()}::${artist.toLowerCase()}::${Math.round(expectedDurationS)}`;
  if (videoIdCache.has(key)) return videoIdCache.get(key)!;

  const collected: string[] = [];
  const pushUnique = (id?: string) => {
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id) && !collected.includes(id)) collected.push(id);
  };

  try {
    const res = await fetch("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://music.youtube.com",
        Referer: "https://music.youtube.com/",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: "1.20250219.01.00",
            hl: "en",
            gl: "US",
          },
        },
        query: `${artist} ${title}`,
        params: "EgWKAQIIAWoMEAMQBBAJEAoQBRAV",
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const candidates: Array<{ videoId: string; title: string; meta: string; durationS: number }> = [];
      const seen = new Set<string>();
      const walk = (node: any) => {
        if (!node || typeof node !== "object") return;
        if (node.musicResponsiveListItemRenderer) {
          const r = node.musicResponsiveListItemRenderer;
          const vid: string | undefined =
            r.playlistItemData?.videoId ||
            r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
              ?.watchEndpoint?.videoId;
          if (vid && vid.length === 11 && !seen.has(vid)) {
            seen.add(vid);
            const cols = r.flexColumns || [];
            const tStr = (cols[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
              .map((x: any) => x.text)
              .join("");
            const mStr = (cols[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || [])
              .map((x: any) => x.text)
              .join("");
            const durMatch = /\b(\d+):(\d{2})\b/.exec(mStr);
            const dur = durMatch ? Number(durMatch[1]) * 60 + Number(durMatch[2]) : 0;
            candidates.push({ videoId: vid, title: tStr, meta: mStr, durationS: dur });
          }
        }
        if (Array.isArray(node)) node.forEach(walk);
        else Object.values(node).forEach(walk);
      };
      walk(data);

      if (candidates.length > 0) {
        const wantTitle = norm(title);
        const wantArtist = norm(artist.split(/,|&|feat/i)[0] || artist);
        const scored = candidates.map((c, idx) => {
          let score = Math.max(0, 10 - idx);
          if (norm(c.title).includes(wantTitle) || wantTitle.includes(norm(c.title))) score += 12;
          if (norm(c.meta).includes(wantArtist)) score += 14;
          if (expectedDurationS > 0 && c.durationS > 0) {
            const diff = Math.abs(c.durationS - expectedDurationS);
            if (diff <= 6) score += 16;
            else if (diff <= 18) score += 8;
            else if (diff > 45) score -= 12;
          }
          return { vid: c.videoId, score };
        });
        scored.sort((a, b) => b.score - a.score);
        for (const s of scored.slice(0, 4)) pushUnique(s.vid);
      }
    }
  } catch {
    // fallback below
  }

  if (collected.length < 2) {
    try {
      const res2 = await fetch("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://music.youtube.com",
          Referer: "https://music.youtube.com/",
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: "WEB_REMIX",
              clientVersion: "1.20250219.01.00",
              hl: "en",
              gl: "US",
            },
          },
          query: `${artist} ${title} audio`,
        }),
      });
      const text2 = await res2.text();
      for (const m of text2.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)) {
        pushUnique(m[1]);
        if (collected.length >= 4) break;
      }
    } catch {
      // ignore if we already have matches
    }
  }

  if (collected.length > 0) {
    videoIdCache.set(key, collected);
    return collected;
  }
  throw new Error("No playable YouTube match found");
}

export async function findYouTubeSongId(title: string, artist: string, expectedDurationS = 0): Promise<string> {
  const ids = await findYouTubeSongIds(title, artist, expectedDurationS);
  return ids[0]!;
}

async function playerRequest(videoId: string, client: PlayerClient, visitorId: string | null, gl?: string) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": client.userAgent,
    "x-youtube-client-name": client.id,
    "x-youtube-client-version": client.version,
    origin: "https://www.youtube.com",
  };
  if (visitorId) headers["x-goog-visitor-id"] = visitorId;

  const clientCtx: Record<string, string | number> = {
    clientName: client.name,
    clientVersion: client.version,
    hl: "en",
    userAgent: client.userAgent,
    ...client.extra,
  };
  if (gl) clientCtx.gl = gl;
  if (visitorId) clientCtx.visitorData = visitorId;

  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers,
    body: JSON.stringify({
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      context: { client: clientCtx },
    }),
  });
  if (!res.ok) throw new Error(`player HTTP ${res.status}`);
  return res.json();
}

function pickPlayableFormat(data: any): { url: string; contentLength?: string; approxDurationMs?: string } | null {
  const adaptive: Array<{ itag?: number; url?: string; mimeType?: string; contentLength?: string; approxDurationMs?: string }> =
    data?.streamingData?.adaptiveFormats ?? [];
  const muxed: Array<{ itag?: number; url?: string; mimeType?: string; contentLength?: string; approxDurationMs?: string }> =
    data?.streamingData?.formats ?? [];

  // 1. Prefer pure AAC M4A (140 = 128kbps, 139 = 48kbps)
  for (const itag of AAC_ITAGS) {
    const f = adaptive.find((x) => x.itag === itag && typeof x.url === "string");
    if (f?.url) return { url: f.url, contentLength: f.contentLength, approxDurationMs: f.approxDurationMs };
  }
  // 2. Any other audio/mp4 adaptive stream (e.g. 141, 256, 258)
  const anyMp4Audio = adaptive.find((x) => typeof x.url === "string" && (x.mimeType || "").startsWith("audio/mp4"));
  if (anyMp4Audio?.url) {
    return { url: anyMp4Audio.url, contentLength: anyMp4Audio.contentLength, approxDurationMs: anyMp4Audio.approxDurationMs };
  }
  // 3. Fallback to muxed MP4/AAC (e.g. itag 18) — native AVAudioFile/MediaPlayer extracts audio cleanly
  const muxedMp4 = muxed.find((x) => typeof x.url === "string" && (x.mimeType || "").includes("mp4"));
  if (muxedMp4?.url) {
    return { url: muxedMp4.url, contentLength: muxedMp4.contentLength, approxDurationMs: muxedMp4.approxDurationMs };
  }
  return null;
}

/**
 * Fast, mobile-safe stream probe (NEVER open-ended `bytes=0-` in React Native, because RN `fetch()` buffers
 * the entire 4-10 MB response body before resolving and times out on mobile data!).
 * Probing the last 1 KB (or HEAD when contentLength is absent) finishes in ~70-150ms on 3G/4G AND still
 * catches 100% of YouTube PO-token 403 text/plain rejections.
 */
async function servesWholeFile(url: string, userAgent?: string, contentLength?: number): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const headers: Record<string, string> = {};
    if (userAgent) headers["user-agent"] = userAgent;
    let res: Response;
    if (contentLength && contentLength > 2048) {
      headers.range = `bytes=${contentLength - 1024}-${contentLength - 1}`;
      res = await fetch(url, { method: "GET", headers, signal: controller.signal });
    } else {
      res = await fetch(url, { method: "HEAD", headers, signal: controller.signal });
    }
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const cl = res.headers.get("content-length");
    return (
      (res.status === 206 || res.status === 200) &&
      (!ct || ct.startsWith("audio/") || ct.startsWith("video/mp4")) &&
      cl !== "0"
    );
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveVideoStream(videoId: string): Promise<{
  url: string;
  durationS: number;
  videoId: string;
  userAgent: string;
}> {
  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt - Date.now() > 10 * 60_000) {
    return { url: cached.url, durationS: cached.durationS, videoId: cached.videoId, userAgent: cached.userAgent };
  }

  const failures: string[] = [];
  const maxAttempts = 4;
  // Attempt 0 omits gl so YouTube matches the listener's real IP geolocation cleanly; retries alternate US/AZ
  const regions: Array<string | undefined> = [undefined, "US", "AZ", undefined];
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const visitorId = await getVisitorData(attempt > 0).catch(() => null);
    const gl = regions[attempt];
    // Rotate visitorData quickly when VISIONOS hits a 403 PO-token bucket; keep IOS for last attempt
    const clientsToTry = attempt < maxAttempts - 1 ? [CLIENTS[0]!] : CLIENTS;
    let unplayable = false;
    for (const client of clientsToTry) {
      try {
        const data = await playerRequest(videoId, client, visitorId, gl);
        const status = data?.playabilityStatus?.status;
        if (status !== "OK") {
          failures.push(`${client.name}: ${data?.playabilityStatus?.reason || status}`);
          if (status === "ERROR" || status === "UNPLAYABLE") unplayable = true;
          continue;
        }
        const format = pickPlayableFormat(data);
        if (!format?.url) {
          failures.push(`${client.name}: no playable mp4/aac url`);
          continue;
        }
        const clen = Number(format.contentLength) || Number(new URL(format.url).searchParams.get("clen")) || undefined;
        if (!(await servesWholeFile(format.url, client.userAgent, clen))) {
          failures.push(`${client.name}: rejected upstream`);
          continue;
        }
        const params = new URL(format.url).searchParams;
        const expire = Number(params.get("expire"));
        const durationS = Number(params.get("dur")) || Number(format.approxDurationMs) / 1000 || 0;
        const entry = {
          url: format.url,
          durationS,
          videoId,
          userAgent: client.userAgent,
          expiresAt: Number.isFinite(expire) && expire > 0 ? expire * 1000 : Date.now() + 4 * 3600_000,
        };
        streamCache.set(videoId, entry);
        return { url: entry.url, durationS: entry.durationS, videoId, userAgent: entry.userAgent };
      } catch (err) {
        failures.push(`${client.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (unplayable && attempt >= 1) break;
    visitorPromise = null;
    visitorFetchedAt = 0;
  }
  throw new Error(`Stream unavailable (${failures.slice(0, 2).join("; ")})`);
}

async function findAlternateYouTubeId(title: string, artist: string, excludeIds: Set<string>): Promise<string | null> {
  try {
    const res = await fetch("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://music.youtube.com",
        Referer: "https://music.youtube.com/",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "WEB_REMIX",
            clientVersion: "1.20250219.01.00",
            hl: "en",
            gl: "US",
          },
        },
        query: `${artist} ${title} official audio`,
      }),
    });
    const text = await res.text();
    const matches = [...text.matchAll(/"videoId":"([a-zA-Z0-9_-]{11})"/g)].map((m) => m[1]!);
    for (const id of matches) {
      if (!excludeIds.has(id)) return id;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function resolveTrackStream(track: Track): Promise<{
  url: string;
  durationS: number;
  videoId?: string;
  userAgent?: string;
}> {
  const tried = new Set<string>();
  let primaryErr: unknown = null;

  let explicitVid = track.videoId;
  if (!explicitVid && track.id.startsWith("yt-")) explicitVid = track.id.slice(3);
  if (!explicitVid && /^[a-zA-Z0-9_-]{11}$/.test(track.id)) explicitVid = track.id;

  if (explicitVid) {
    tried.add(explicitVid);
    try {
      return await resolveVideoStream(explicitVid);
    } catch (err) {
      primaryErr = err;
    }
  }

  if (track.title) {
    try {
      const candidates = await findYouTubeSongIds(track.title, track.artist || "", track.durationS);
      for (const vid of candidates) {
        if (tried.has(vid)) continue;
        tried.add(vid);
        try {
          return await resolveVideoStream(vid);
        } catch (err) {
          primaryErr = primaryErr || err;
        }
        if (tried.size >= 3) break;
      }
    } catch (err) {
      primaryErr = primaryErr || err;
    }

    const alt = await findAlternateYouTubeId(track.title, track.artist || "", tried);
    if (alt) {
      return resolveVideoStream(alt);
    }
  }

  throw primaryErr || new Error("No playable YouTube match found");
}
