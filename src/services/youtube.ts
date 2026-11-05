// youtube music catalog and audio streams, through youtubei.js (MIT).
// everything runs on the device, from the user's own connection.
import { Innertube } from "youtubei.js";
import type {
  ArtistRef,
  Collection,
  CollectionCard,
  CollectionKind,
  SearchResults,
  Shelf,
  ShelfItem,
  Track,
} from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Node = any;

let client: Promise<Innertube> | null = null;

// youtubei.js posts json bodies without a content-type in browser / react native
// builds; fetch then labels them text/plain and youtube answers 400
const jsonFetch: typeof fetch = (input, init) => {
  const request = input instanceof Request ? input : null;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const headers = new Headers(init?.headers ?? request?.headers);
  if (method === "POST" && !/json/.test(headers.get("content-type") ?? ""))
    headers.set("content-type", "application/json");
  return fetch(input, { ...init, headers });
};

export function youtube(): Promise<Innertube> {
  client ??= Innertube.create({
    generate_session_locally: true,
    retrieve_player: false,
    retrieve_innertube_config: false,
    lang: "en",
    location: "AZ",
    fetch: jsonFetch,
  }).catch((error) => {
    client = null;
    throw error;
  });
  return client;
}

/** forget the session (new visitor id) after youtube starts refusing it */
export function resetYoutube(): void {
  client = null;
}

// ---------------------------------------------------------------- mapping --

const text = (value: Node): string =>
  value == null ? "" : typeof value === "string" ? value : String(value.toString?.() ?? "");

function artwork(node: Node, size = 544): string {
  const list: Node[] =
    node?.thumbnail?.contents ?? node?.thumbnails ?? node?.thumbnail ?? [];
  const items = Array.isArray(list) ? list : [];
  const best = [...items].sort((a, b) => (b?.width ?? 0) - (a?.width ?? 0))[0];
  const url: string = best?.url ?? "";
  if (!url) return "";
  // googleusercontent artwork can be asked for at any square size
  if (/googleusercontent|ggpht/.test(url))
    return url.replace(/=w\d+-h\d+[^&]*$/, `=w${size}-h${size}-l90-rj`);
  // video thumbnails: the highest one youtube keeps for every upload
  return url.replace(/\/(hq|sd|mq)?default\.jpg.*$/, "/hqdefault.jpg");
}

function artistsOf(node: Node): ArtistRef[] {
  const list: Node[] = node?.artists ?? node?.authors ?? (node?.author ? [node.author] : []);
  return list
    .map((artist) => ({
      id: artist?.channel_id ?? artist?.id ?? undefined,
      name: text(artist?.name),
    }))
    .filter((artist) => artist.name);
}

function durationMs(node: Node): number {
  const seconds = node?.duration?.seconds;
  if (typeof seconds === "number") return seconds * 1000;
  const raw = text(node?.duration?.text ?? node?.duration);
  const parts = raw.split(":").map(Number);
  if (parts.length < 2 || parts.some((part) => !Number.isFinite(part))) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0) * 1000;
}

function toTrack(node: Node, fallbackArtwork = ""): Track | null {
  const id: string | undefined = node?.id ?? node?.video_id ?? node?.videoId;
  const title = text(node?.title ?? node?.name);
  if (!id || !/^[\w-]{11}$/.test(id) || !title) return null;
  return {
    id,
    title,
    artists: artistsOf(node),
    ...(node?.album?.name ? { album: { id: node.album.id, name: text(node.album.name) } } : {}),
    durationMs: durationMs(node),
    artwork: artwork(node) || fallbackArtwork,
    ...(node?.badges?.some?.((b: Node) => /explicit/i.test(text(b?.label ?? b?.icon_type)))
      ? { explicit: true }
      : {}),
  };
}

function kindOf(node: Node): CollectionKind | null {
  const type = node?.item_type;
  if (type === "album" || type === "playlist" || type === "artist") return type;
  const id: string = node?.id ?? "";
  if (id.startsWith("MPREb")) return "album";
  if (id.startsWith("VL") || id.startsWith("RDCLAK") || id.startsWith("PL")) return "playlist";
  if (id.startsWith("UC")) return "artist";
  return null;
}

function toCard(node: Node): CollectionCard | null {
  const kind = kindOf(node);
  const id: string | undefined = node?.id;
  if (!kind || !id) return null;
  return {
    kind,
    id,
    title: text(node?.title ?? node?.name),
    subtitle: text(node?.subtitle) || artistsOf(node).map((a) => a.name).join(", "),
    artwork: artwork(node),
  };
}

function toShelfItem(node: Node): ShelfItem | null {
  const track = node?.item_type === "song" || node?.item_type === "video" ? toTrack(node) : null;
  if (track) return { type: "track", track };
  const card = toCard(node);
  if (card) return { type: "collection", collection: card };
  const fallback = toTrack(node);
  return fallback ? { type: "track", track: fallback } : null;
}

function toShelf(section: Node): Shelf | null {
  const title = text(section?.header?.title ?? section?.title);
  const items = (section?.contents ?? [])
    .map(toShelfItem)
    .filter((item: ShelfItem | null): item is ShelfItem => Boolean(item));
  return title && items.length > 0 ? { title, items } : null;
}

const compact = <T,>(list: (T | null | undefined)[]): T[] =>
  list.filter((item): item is T => item != null);

// ---------------------------------------------------------------- catalog --

export async function homeFeed(): Promise<Shelf[]> {
  const yt = await youtube();
  const feed = await yt.music.getHomeFeed();
  return compact((feed.sections ?? []).map(toShelf));
}

export async function search(query: string): Promise<SearchResults> {
  const yt = await youtube();
  const [songs, artists, albums, playlists] = await Promise.all([
    yt.music.search(query, { type: "song" }).catch(() => null),
    yt.music.search(query, { type: "artist" }).catch(() => null),
    yt.music.search(query, { type: "album" }).catch(() => null),
    yt.music.search(query, { type: "playlist" }).catch(() => null),
  ]);
  const list = (result: Node, key: string): Node[] => result?.[key]?.contents ?? [];
  const songList = compact(list(songs, "songs").map((node) => toTrack(node)));
  const artistList = compact(list(artists, "artists").map(toCard));
  return {
    top: artistList[0]
      ? { type: "collection", collection: artistList[0] }
      : songList[0]
        ? { type: "track", track: songList[0] }
        : undefined,
    songs: songList,
    artists: artistList,
    albums: compact(list(albums, "albums").map(toCard)),
    playlists: compact(list(playlists, "playlists").map(toCard)),
  };
}

export async function searchSuggestions(query: string): Promise<string[]> {
  const yt = await youtube();
  const sections = await yt.music.getSearchSuggestions(query).catch(() => []);
  return compact(
    (sections as Node[]).flatMap((section) =>
      (section?.contents ?? []).map((item: Node) => text(item?.suggestion) || null),
    ),
  ).slice(0, 8);
}

/** the radio youtube music builds from a song: what plays next, in the same taste */
export async function upNext(videoId: string): Promise<Track[]> {
  const yt = await youtube();
  const panel = await yt.music.getUpNext(videoId, true);
  return compact((panel.contents ?? []).map((node: Node) => toTrack(node)));
}

export async function album(id: string): Promise<Collection> {
  const yt = await youtube();
  const page: Node = await yt.music.getAlbum(id);
  const art = artwork(page.header ?? page.background ?? {});
  return {
    kind: "album",
    id,
    title: text(page.header?.title),
    subtitle: compact([
      text(page.header?.strapline_text_one ?? page.header?.author?.name) || null,
      text(page.header?.subtitle) || null,
    ]).join(" · "),
    artwork: art,
    tracks: compact<Track>((page.contents ?? []).map((node: Node) => toTrack(node, art))).map(
      (track: Track) => ({
        ...track,
        artists: track.artists.length
          ? track.artists
          : page.header?.author
            ? [{ id: page.header.author.channel_id, name: text(page.header.author.name) }]
            : [],
        album: track.album ?? { id, name: text(page.header?.title) },
      }),
    ),
  };
}

export async function playlist(id: string): Promise<Collection> {
  const yt = await youtube();
  const page: Node = await yt.music.getPlaylist(id);
  let items: Node[] = page.contents ?? page.items ?? [];
  let next: Node = page;
  // long playlists come in pages of 100
  while (next?.has_continuation && items.length < 300) {
    next = await next.getContinuation().catch(() => null);
    if (!next) break;
    items = items.concat(next.contents ?? next.items ?? []);
  }
  return {
    kind: "playlist",
    id,
    title: text(page.header?.title),
    subtitle: text(page.header?.subtitle ?? page.header?.second_subtitle),
    artwork: artwork(page.header ?? {}),
    tracks: compact(items.map((node) => toTrack(node))),
  };
}

export async function artist(id: string): Promise<Collection> {
  const yt = await youtube();
  const page: Node = await yt.music.getArtist(id);
  const sections: Node[] = page.sections ?? [];
  const songsShelf = sections.find((section) => section?.type === "MusicShelf");
  return {
    kind: "artist",
    id,
    title: text(page.header?.title),
    subtitle: text(page.header?.subscription_button?.subscriber_count ?? page.header?.subtitle),
    artwork: artwork(page.header ?? {}, 900),
    tracks: compact((songsShelf?.contents ?? []).map((node: Node) => toTrack(node))),
    shelves: compact(
      sections.filter((section) => section !== songsShelf).map(toShelf),
    ),
  };
}
