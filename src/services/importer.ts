// bring a playlist over from another app by its link. spotify and apple music
// pages carry the track list (title, artist, length); each track is then matched
// to the same song on youtube music. youtube links are read directly.
import type { Track } from "./types";
import { playlist, searchSongs } from "./youtube";
import { tr } from "../i18n";

export interface ForeignTrack {
  title: string;
  artist: string;
  durationMs: number;
}

export interface ImportSource {
  service: "spotify" | "apple" | "youtube";
  name: string;
  tracks: ForeignTrack[];
  /** youtube playlists come back already playable */
  ready?: Track[];
}

export interface ImportResult {
  name: string;
  service: ImportSource["service"];
  tracks: Track[];
  missing: ForeignTrack[];
}

const BROWSER_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

async function page(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": BROWSER_UA, "accept-language": "en" } });
  if (!res.ok) throw new Error(tr("import.err.http", { status: res.status }));
  return res.text();
}

async function fromSpotify(url: URL): Promise<ImportSource> {
  const match = url.pathname.match(/\/(playlist|album|track)\/([A-Za-z0-9]+)/);
  if (!match) throw new Error(tr("import.err.noPlaylist"));
  const html = await page(`https://open.spotify.com/embed/${match[1]}/${match[2]}`);
  const data = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!data) throw new Error(tr("import.err.noTracks", { service: "Spotify" }));
  const entity = JSON.parse(data[1])?.props?.pageProps?.state?.data?.entity;
  const list: { title?: string; subtitle?: string; duration?: number }[] = entity?.trackList ?? [];
  return {
    service: "spotify",
    name: entity?.name ?? tr("import.defaultName", { service: "Spotify" }),
    tracks: list
      .filter((item) => item.title)
      .map((item) => ({ title: item.title!, artist: item.subtitle ?? "", durationMs: item.duration ?? 0 })),
  };
}

async function fromApple(url: URL): Promise<ImportSource> {
  const html = await page(url.toString());
  const data = html.match(/<script[^>]*id="serialized-server-data"[^>]*>([\s\S]*?)<\/script>/);
  if (!data) throw new Error(tr("import.err.noTracks", { service: "Apple Music" }));
  const tracks: ForeignTrack[] = [];
  let name = "";
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== "object") return;
    const item = node as Record<string, unknown>;
    if (typeof item.id === "string" && item.id.startsWith("track-lockup") && typeof item.title === "string") {
      tracks.push({
        title: item.title,
        artist: typeof item.artistName === "string" ? item.artistName : "",
        durationMs: typeof item.duration === "number" ? item.duration : 0,
      });
      return;
    }
    if (!name && typeof item.title === "string" && item.$kind === "ContainerDetailHeaderLockup") name = item.title;
    Object.values(item).forEach(walk);
  };
  walk(JSON.parse(data[1]));
  if (!name) name = html.match(/<title>([^<]*)<\/title>/)?.[1]?.replace(/\s+on Apple Music.*$/i, "").trim() ?? "";
  name = name.replace(/^[‎‏\s]+/, "").replace(/\s*[-–]\s*(Playlist|Album|Single|EP).*$/i, "").trim();
  return { service: "apple", name: name || tr("import.defaultName", { service: "Apple Music" }), tracks };
}

async function fromYoutube(url: URL): Promise<ImportSource> {
  const id = url.searchParams.get("list");
  if (!id) throw new Error(tr("import.err.noPlaylist"));
  const list = await playlist(id.startsWith("VL") ? id : `VL${id}`);
  return { service: "youtube", name: list.title || tr("import.defaultName", { service: "YouTube" }), tracks: [], ready: list.tracks };
}

export function detectService(link: string): ImportSource["service"] | null {
  if (/spotify\.(com|link)/i.test(link)) return "spotify";
  if (/music\.apple\.com/i.test(link)) return "apple";
  if (/youtu(\.be|be\.com)/i.test(link)) return "youtube";
  return null;
}

export async function readPlaylistLink(link: string): Promise<ImportSource> {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    throw new Error(tr("import.err.notLink"));
  }
  switch (detectService(link)) {
    case "spotify":
      return fromSpotify(url);
    case "apple":
      return fromApple(url);
    case "youtube":
      return fromYoutube(url);
    default:
      throw new Error(tr("import.err.needLink"));
  }
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, " ")
    .replace(/feat\.?|ft\.?/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function score(candidate: Track, wanted: ForeignTrack): number {
  const title = normalize(candidate.title);
  const target = normalize(wanted.title);
  const words = target.split(" ").filter(Boolean);
  const titleHit = words.filter((word) => title.includes(word)).length / Math.max(1, words.length);
  const artist = normalize(candidate.artists.map((a) => a.name).join(" "));
  const artistHit = normalize(wanted.artist)
    .split(" ")
    .some((word) => word.length > 1 && artist.includes(word))
    ? 1
    : 0;
  const lengthGap =
    wanted.durationMs && candidate.durationMs ? Math.abs(wanted.durationMs - candidate.durationMs) / 1000 : 8;
  return titleHit * 3 + artistHit * 2 - Math.min(3, lengthGap / 6);
}

/** the youtube music song that is the same recording as `wanted`, if there is one */
export async function matchTrack(wanted: ForeignTrack): Promise<Track | null> {
  const results = await searchSongs(`${wanted.title} ${wanted.artist}`).catch(() => [] as Track[]);
  const best = results
    .slice(0, 6)
    .map((track) => ({ track, score: score(track, wanted) }))
    .sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 2.5 ? best.track : null;
}

export async function importPlaylist(
  link: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const source = await readPlaylistLink(link);
  if (source.ready) return { name: source.name, service: source.service, tracks: source.ready, missing: [] };
  const found: (Track | null)[] = new Array(source.tracks.length).fill(null);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < source.tracks.length) {
      const index = next++;
      found[index] = await matchTrack(source.tracks[index]);
      onProgress?.(++done, source.tracks.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return {
    name: source.name,
    service: source.service,
    tracks: found.filter((track): track is Track => track !== null),
    missing: source.tracks.filter((_, i) => !found[i]),
  };
}
