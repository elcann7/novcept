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
    location: "US",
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
  // video thumbnails: hqdefault exists for every upload (the artwork view crops
  // its letterbox bars away)
  return url.replace(/\/(hq|sd|mq|maxres)?default\.jpg.*$|\/hq720\.jpg.*$/, "/hqdefault.jpg");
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

/**
 * youtube music's own ranking ("top results"): songs and videos together, so user
 * uploads like remixes show up too, plus artists / albums / playlists.
 */
export async function search(query: string): Promise<SearchResults> {
  const yt = await youtube();
  const [mixed, albums] = await Promise.all([
    yt.music.search(query),
    yt.music.search(query, { type: "album" }).catch(() => null),
  ]);
  const nodes: Node[] = [];
  let top: ShelfItem | undefined;
  for (const section of (mixed as Node).contents ?? []) {
    if (section?.type === "MusicCardShelf") {
      const card = section.title?.endpoint ? section : section;
      const item = toShelfItem({
        ...card,
        id: card.on_tap?.payload?.videoId ?? card.endpoint?.payload?.videoId ?? card.on_tap?.payload?.browseId ?? card.endpoint?.payload?.browseId ?? card.id,
        title: card.title,
        item_type: card.subtitle?.toString?.().toLowerCase().startsWith("artist") ? "artist" : undefined,
      });
      if (item) top = item;
      nodes.push(...(card.contents ?? []));
      continue;
    }
    nodes.push(...(section?.contents ?? []));
  }
  const tracks: Track[] = [];
  const artists: CollectionCard[] = [];
  const playlists: CollectionCard[] = [];
  const seen = new Set<string>();
  for (const node of nodes) {
    const item = toShelfItem(node);
    if (!item) continue;
    if (item.type === "track") {
      if (seen.has(item.track.id)) continue;
      seen.add(item.track.id);
      tracks.push(item.track);
    } else if (item.collection.kind === "artist") artists.push(item.collection);
    else if (item.collection.kind === "playlist") playlists.push(item.collection);
  }
  // the top artist card lists its songs without repeating the artist
  const topArtist =
    top?.type === "collection" && top.collection.kind === "artist"
      ? { id: top.collection.id, name: top.collection.title }
      : null;
  const songs = topArtist
    ? tracks.map((track) => (track.artists.length ? track : { ...track, artists: [topArtist] }))
    : tracks;
  return {
    top: top ?? (songs[0] ? { type: "track", track: songs[0] } : undefined),
    songs,
    artists,
    albums: compact(((albums as Node)?.albums?.contents ?? []).map(toCard)),
    playlists,
  };
}

/** explore: new albums & singles, new music videos */
export async function explore(): Promise<Shelf[]> {
  const yt = await youtube();
  const page: Node = await yt.music.getExplore();
  return compact<Shelf>((page.sections ?? []).map(toShelf)).filter((shelf) => !/moods/i.test(shelf.title));
}

/** songs only, for seeds and trending rows */
export async function searchSongs(query: string): Promise<Track[]> {
  const yt = await youtube();
  const result: Node = await yt.music.search(query, { type: "song" });
  return compact((result?.songs?.contents ?? []).map((node: Node) => toTrack(node)));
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

// ------------------------------------------------------------ discovery --

/** artists only (search tab's "artist" filter): round photos for taste onboarding */
export async function searchArtists(query: string): Promise<CollectionCard[]> {
  const yt = await youtube();
  const result: Node = await yt.music.search(query, { type: "artist" });
  return compact<CollectionCard>((result?.artists?.contents ?? []).map(toCard))
    .filter((card) => card.kind === "artist")
    .map((card) => ({ ...card, artwork: card.artwork.replace(/=w\d+-h\d+.*$/, "=w200-h200-l90-rj") }));
}

/** the most listened artists of a country on youtube music's charts ("ZZ" = the world) */
export async function chartArtists(country: string): Promise<CollectionCard[]> {
  const yt = await youtube();
  const res: Node = await yt.actions.execute("/browse", {
    browseId: "FEmusic_charts",
    client: "YTMUSIC",
    formData: { selectedValues: [country] },
  });
  const found: CollectionCard[] = [];
  const walk = (node: Node) => {
    if (!node || typeof node !== "object") return;
    const row = node.musicResponsiveListItemRenderer;
    const id: string | undefined = row?.navigationEndpoint?.browseEndpoint?.browseId;
    if (row && id?.startsWith("UC")) {
      const name: string = row.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text ?? "";
      const thumbs: Node[] = row.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails ?? [];
      const url: string = thumbs[thumbs.length - 1]?.url ?? "";
      if (name && url) found.push({ kind: "artist", id, title: name, subtitle: "", artwork: url.replace(/=w\d+-h\d+.*$/, "=w200-h200-l90-rj") });
      return;
    }
    for (const key in node) walk(node[key]);
  };
  walk(res?.data);
  return found;
}

/**
 * new albums & singles for everyone. getExplore()'s own "New albums & singles" is picked
 * by the visitor's ip (the gl / timezone of the request are ignored), so on a phone in
 * Baku it is all local: this asks the catalog for this year's releases instead.
 */
export async function newAlbums(): Promise<CollectionCard[]> {
  const yt = await youtube();
  const year = new Date().getFullYear();
  const queries = [`new albums ${year}`, `${year} new album pop`, `${year} new album hip hop`, `${year} new album rock`, `${year} new album latin`];
  const lists = await Promise.all(
    queries.map((query) =>
      yt.music
        .search(query, { type: "album" })
        .then((result: Node) => (result?.albums?.contents ?? []) as Node[])
        .catch(() => [] as Node[]),
    ),
  );
  const seen = new Set<string>();
  const artists = new Set<string>();
  const out: CollectionCard[] = [];
  // round-robin over the queries so one genre does not fill the shelf
  for (let i = 0; i < 20; i++) {
    for (const list of lists) {
      const node = list[i];
      if (!node || Number(node.year) < year) continue;
      const card = toCard(node);
      if (!card || card.kind !== "album" || seen.has(card.id) || !card.artwork) continue;
      const by = card.subtitle.toLowerCase();
      if (artists.has(by)) continue;
      seen.add(card.id);
      artists.add(by);
      out.push(card);
    }
  }
  return out.slice(0, 20);
}
