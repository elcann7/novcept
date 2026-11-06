// audio stream urls straight from youtube's player endpoint. the catalog uses
// youtubei.js, but its player request for these clients leaves out device fields
// youtube now checks, so streams get their own small request.
import type { AudioStream } from "./types";

interface PlayerClient {
  name: string;
  id: string;
  version: string;
  userAgent: string;
  extra: Record<string, string | number>;
}

// device clients whose aac urls play without a po token. VISIONOS serves the whole
// file; the others are kept as a fallback and probed (some stop after ~1 MB).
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
const PROBE_FROM_END = 100;

let visitor: Promise<string> | null = null;

/** youtube's anonymous session id, the same one youtube.com hands a new browser */
function visitorData(): Promise<string> {
  visitor ??= fetch("https://www.youtube.com/sw.js_data")
    .then((res) => res.text())
    .then((body) => {
      const data = JSON.parse(body.replace(/^\)\]\}'/, ""));
      const id = data?.[0]?.[2]?.[0]?.[0]?.[13];
      if (typeof id !== "string" || !id) throw new Error("no visitor data");
      return id;
    })
    .catch((error) => {
      visitor = null;
      throw error;
    });
  return visitor;
}

async function playerRequest(videoId: string, client: PlayerClient, visitorId: string) {
  const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": client.userAgent,
      "x-youtube-client-name": client.id,
      "x-youtube-client-version": client.version,
      "x-goog-visitor-id": visitorId,
      origin: "https://www.youtube.com",
    },
    body: JSON.stringify({
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
      context: {
        client: {
          clientName: client.name,
          clientVersion: client.version,
          hl: "en",
          gl: "AZ",
          visitorData: visitorId,
          userAgent: client.userAgent,
          ...client.extra,
        },
      },
    }),
  });
  if (!res.ok) throw new Error(`player HTTP ${res.status}`);
  return res.json();
}

async function servesWholeFile(url: string, length?: number): Promise<boolean> {
  const start = length && length > PROBE_FROM_END ? length - PROBE_FROM_END : 0;
  try {
    const res = await fetch(url, { headers: { range: `bytes=${start}-${start + 99}` } });
    return res.status === 206 || res.status === 200;
  } catch {
    return false;
  }
}

export async function resolveStream(videoId: string): Promise<AudioStream> {
  const failures: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const visitorId = await visitorData();
    for (const client of CLIENTS) {
      try {
        const data = await playerRequest(videoId, client, visitorId);
        const status = data?.playabilityStatus?.status;
        if (status !== "OK") {
          failures.push(`${client.name}: ${data?.playabilityStatus?.reason || status}`);
          continue;
        }
        const formats: any[] = data?.streamingData?.adaptiveFormats ?? [];
        const format = AAC_ITAGS.map((itag) =>
          formats.find((f) => f.itag === itag && typeof f.url === "string"),
        ).find(Boolean);
        if (!format) {
          failures.push(`${client.name}: no aac url`);
          continue;
        }
        const length = Number(format.contentLength) > 0 ? Number(format.contentLength) : undefined;
        if (!(await servesWholeFile(format.url, length))) {
          failures.push(`${client.name}: url stops part way`);
          continue;
        }
        const params = new URL(format.url).searchParams;
        const expire = Number(params.get("expire"));
        const durationS = Number(params.get("dur")) || Number(format.approxDurationMs) / 1000 || 0;
        return {
          url: format.url,
          mimeType: "audio/mp4",
          ...(length ? { contentLength: length } : {}),
          ...(durationS > 0 ? { durationS } : {}),
          expiresAt: Number.isFinite(expire) && expire > 0 ? expire * 1000 : Date.now() + 5 * 3600_000,
          client: client.name,
        };
      } catch (error) {
        failures.push(`${client.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    // a refused session gets a fresh visitor id once
    visitor = null;
  }
  throw new Error(`No playable stream (${failures.join("; ")})`);
}
