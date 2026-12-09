// High-craft Music Catalog:
// - Search: YouTube Music Official Songs FIRST (recursive parser matching Novcept-PC) + popularity-ranked Deezer + YTM Remixes/Videos
//   so searching "snowman" ALWAYS returns Sia - Snowman #1, never random low-rank covers.
// - Home: Built from the listener's real artists or iconic global artists via Deezer /artist/{id}/top + /albums
//   (NEVER Deezer's broken geolocated /chart/0 that injects random regional/OST noise).
import type { Album, Artist, HomeCatalog, TastePrefs, Track } from "../types/music";

const GLOBAL_ICON_ARTISTS = [
  { name: "The Weeknd", id: 4050205 },
  { name: "Tame Impala", id: 353907 },
  { name: "Arctic Monkeys", id: 529 },
  { name: "Frank Ocean", id: 12178 },
  { name: "Billie Eilish", id: 9635624 },
  { name: "SZA", id: 5402190 },
  { name: "Lana Del Rey", id: 1424821 },
  { name: "Daft Punk", id: 27 },
  { name: "Kendrick Lamar", id: 525046 },
  { name: "Travis Scott", id: 4495513 },
  { name: "Cigarettes After Sex", id: 5511730 },
  { name: "Coldplay", id: 892 },
];

const GENRE_SEEDS: Record<string, string[]> = {
  "Indie & Alt": ["Tame Impala", "Arctic Monkeys", "Mac DeMarco", "The Neighbourhood"],
  "R&B & Soul": ["Frank Ocean", "SZA", "The Weeknd", "Brent Faiyaz"],
  "Hip-Hop": ["Kendrick Lamar", "Travis Scott", "Tyler, The Creator", "Metro Boomin"],
  "Electronic & Synth": ["Daft Punk", "Kaytranada", "Justice", "Fred again.."],
  "Alternative Rock": ["Radiohead", "Arctic Monkeys", "Deftones", "Tame Impala"],
  Pop: ["Billie Eilish", "Lana Del Rey", "Dua Lipa", "Sia"],
  "Ambient & Lo-Fi": ["Cigarettes After Sex", "Beach House", "Joji", "Bonobo"],
  "Jazz & Acoustic": ["Laufey", "Khruangbin", "Norah Jones", "Hozier"],
};

async function fetchJson<T = any>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function mapDzTrack(t: any): Track & { _rank?: number } {
  const cover =
    t.album?.cover_xl ||
    t.album?.cover_big ||
    t.album?.cover_medium ||
    t.artist?.picture_big ||
    t.artist?.picture_medium ||
    "";
  return {
    id: `dz-${t.id}`,
    deezerId: Number(t.id) || undefined,
    title: t.title || t.title_short || "Untitled",
    artist: t.artist?.name || "Unknown",
    artistId: t.artist?.id ? `dz-art-${t.artist.id}` : undefined,
    album: t.album?.title || "",
    albumId: t.album?.id ? `dz-alb-${t.album.id}` : undefined,
    artwork: cover,
    durationS: Number(t.duration) || 0,
    previewUrl: t.preview || undefined,
    explicit: Boolean(t.explicit_lyrics),
    _rank: Number(t.rank) || 0,
  };
}

function mapDzAlbum(a: any): Album {
  return {
    id: `dz-alb-${a.id}`,
    deezerId: Number(a.id) || undefined,
    title: a.title || "Album",
    artist: a.artist?.name || "Unknown",
    artistId: a.artist?.id ? `dz-art-${a.artist.id}` : undefined,
    artwork: a.cover_xl || a.cover_big || a.cover_medium || "",
    nbTracks: Number(a.nb_tracks) || undefined,
    releaseDate: a.release_date || undefined,
  };
}

function mapDzArtist(a: any): Artist {
  return {
    id: `dz-art-${a.id}`,
    deezerId: Number(a.id) || undefined,
    name: a.name || "Artist",
    artwork: a.picture_xl || a.picture_big || a.picture_medium || "",
    fans: Number(a.nb_fan) || undefined,
    albumsCount: Number(a.nb_album) || undefined,
  };
}

async function dzSearchTracks(q: string, limit = 20): Promise<Array<Track & { _rank?: number }>> {
  try {
    const res = await fetchJson<{ data?: any[] }>(
      `https://api.deezer.com/search/track?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
    return (res.data || []).map(mapDzTrack).sort((a, b) => (b._rank || 0) - (a._rank || 0));
  } catch {
    return [];
  }
}

async function dzSearchAlbums(q: string, limit = 12): Promise<Album[]> {
  try {
    const res = await fetchJson<{ data?: any[] }>(
      `https://api.deezer.com/search/album?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
    return (res.data || []).map(mapDzAlbum);
  } catch {
    return [];
  }
}

async function dzSearchArtists(q: string, limit = 10): Promise<Artist[]> {
  try {
    const res = await fetchJson<{ data?: any[] }>(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(q)}&limit=${limit}`,
    );
    return (res.data || []).map(mapDzArtist).sort((a, b) => (b.fans || 0) - (a.fans || 0));
  } catch {
    return [];
  }
}

async function fetchArtistTopAndAlbums(
  artistId: number,
  fallbackName?: string,
): Promise<{ artist: Artist | null; tracks: Track[]; albums: Album[] }> {
  try {
    const [info, topRes, albRes] = await Promise.all([
      fetchJson<any>(`https://api.deezer.com/artist/${artistId}`).catch(() => null),
      fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${artistId}/top?limit=10`).catch(() => ({ data: [] })),
      fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${artistId}/albums?limit=8`).catch(() => ({ data: [] })),
    ]);
    const artist = info?.id ? mapDzArtist(info) : null;
    const tracks = (topRes.data || []).map(mapDzTrack).filter((t) => Boolean(t.artwork));
    const albums = (albRes.data || [])
      .filter((a) => a.record_type !== "single" && a.cover_big)
      .map((a) => mapDzAlbum({ ...a, artist: { id: artistId, name: info?.name || fallbackName || "Artist" } }));
    return { artist, tracks, albums };
  } catch {
    return { artist: null, tracks: [], albums: [] };
  }
}

/**
 * Recursive YouTube Music WEB_REMIX parser (mirrors Novcept-PC/electron/main.cjs).
 * Captures BOTH top-result card (`musicCardShelfRenderer`) and all song rows (`musicResponsiveListItemRenderer`).
 */
async function ytmSearchTracks(rawQuery: string, params?: string): Promise<Track[]> {
  try {
    const data = await fetchJson<any>("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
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
        query: rawQuery,
        ...(params ? { params } : {}),
      }),
    });

    const out: Track[] = [];
    const seen = new Set<string>();

    const walk = (node: any) => {
      if (!node || typeof node !== "object") return;

      // Top Result card in unfiltered / Songs search
      if (node.musicCardShelfRenderer) {
        const card = node.musicCardShelfRenderer;
        const vid: string | undefined =
          card?.title?.runs?.[0]?.navigationEndpoint?.watchEndpoint?.videoId ||
          card?.buttons?.[0]?.buttonRenderer?.command?.watchEndpoint?.videoId ||
          card?.onTap?.watchEndpoint?.videoId;
        if (vid && vid.length === 11 && !seen.has(vid)) {
          seen.add(vid);
          const title = (card?.title?.runs || []).map((x: any) => x.text).join("").trim();
          const sub = (card?.subtitle?.runs || [])
            .map((x: any) => String(x.text || "").trim())
            .join("")
            .split("•")
            .map((s: string) => s.trim())
            .filter(Boolean);
          let artist = sub[0] || "Unknown";
          if (/^(song|video|single)$/i.test(artist) && sub[1]) artist = sub[1];
          const durStr = sub.find((m: string) => /^\d+:\d{2}$/.test(m));
          let durationS = 0;
          if (durStr) {
            const [m, sec] = durStr.split(":").map(Number);
            durationS = (m || 0) * 60 + (sec || 0);
          }
          const thumbs = card?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          let art: string = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          art = art.replace(/=w\d+-h\d+[^&]*/, "=w544-h544-l90-rj");
          if (title) {
            out.push({ id: `yt-${vid}`, videoId: vid, title, artist, artwork: art, durationS });
          }
        }
      }

      if (node.musicResponsiveListItemRenderer) {
        const r = node.musicResponsiveListItemRenderer;
        const vid: string | undefined =
          r.playlistItemData?.videoId ||
          r.overlay?.musicItemThumbnailOverlayRenderer?.content?.musicPlayButtonRenderer?.playNavigationEndpoint
            ?.watchEndpoint?.videoId;
        if (vid && vid.length === 11 && !seen.has(vid)) {
          seen.add(vid);
          const cols = r.flexColumns || [];
          const getRuns = (i: number) =>
            (cols[i]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []).map((x: any) => x.text);
          const title = getRuns(0).join("").trim();
          const meta = getRuns(1)
            .join("")
            .split("•")
            .map((s: string) => s.trim())
            .filter(Boolean);
          let artist = meta[0] || "Unknown Artist";
          if (/^(song|video|episode)$/i.test(artist) && meta[1]) artist = meta[1];
          const durStr = meta.find((m: string) => /^\d+:\d{2}$/.test(m));
          let durationS = 0;
          if (durStr) {
            const [m, s] = durStr.split(":").map(Number);
            durationS = (m || 0) * 60 + (s || 0);
          }
          const albumCandidate = meta.find(
            (m: string) =>
              m !== artist && !/^(song|video|episode)$/i.test(m) && !/^\d+:\d{2}$/.test(m) && !/plays|views/i.test(m),
          );
          const thumbs = r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          let art: string = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          art = art.replace(/=w\d+-h\d+[^&]*/, "=w544-h544-l90-rj");
          if (title) {
            out.push({
              id: `yt-${vid}`,
              videoId: vid,
              title,
              artist,
              album: albumCandidate || "",
              artwork: art,
              durationS,
            });
          }
        }
      }

      if (Array.isArray(node)) node.forEach(walk);
      else Object.values(node).forEach(walk);
    };

    walk(data);
    return out;
  } catch {
    return [];
  }
}

export async function fetchHomeCatalog(taste?: TastePrefs): Promise<HomeCatalog> {
  const pickedArtists = [...new Set((taste?.artists || []).map((a) => a.trim()).filter(Boolean))];
  const pickedGenres = taste?.genres || [];

  let artistIds: Array<{ id: number; name: string }> = [];

  // 1. Resolve user's real taste artists to verified Deezer artist IDs
  const seedNames =
    pickedArtists.length > 0
      ? pickedArtists.slice(0, 8)
      : pickedGenres.length > 0
        ? [...new Set(pickedGenres.flatMap((g) => GENRE_SEEDS[g] || []))].slice(0, 8)
        : [];

  if (seedNames.length > 0) {
    const resolved = await Promise.all(
      seedNames.map(async (name) => {
        const list = await dzSearchArtists(name, 3);
        const exact = list.find((a) => a.name.toLowerCase() === name.toLowerCase()) || list[0];
        return exact?.deezerId ? { id: exact.deezerId, name: exact.name } : null;
      }),
    );
    artistIds = resolved.filter((x): x is { id: number; name: string } => Boolean(x));
  }

  // 2. Fill remaining slots (up to 10 artists) with iconic global studio artists (clean covers, zero regional noise)
  const haveIds = new Set(artistIds.map((a) => a.id));
  for (const icon of GLOBAL_ICON_ARTISTS) {
    if (artistIds.length >= 10) break;
    if (!haveIds.has(icon.id)) {
      artistIds.push(icon);
      haveIds.add(icon.id);
    }
  }

  // 3. Fetch real top tracks & studio albums for each artist in parallel
  const bundles = await Promise.all(artistIds.map((a) => fetchArtistTopAndAlbums(a.id, a.name)));

  const shelves: Track[][] = [[], [], [], []];
  bundles.forEach((b, i) => {
    shelves[i % 4]!.push(...b.tracks.slice(0, 6));
  });
  const [indie, night, synth, alt] = shelves.map((s) => dedupeById(s)) as [Track[], Track[], Track[], Track[]];

  // Round-robin across artists so Quick Picks & Popular right now are diverse, iconic, high-quality songs
  const interleaved: Track[] = [];
  for (let r = 0; r < 5; r++) {
    for (const b of bundles) {
      if (b.tracks[r]) interleaved.push(b.tracks[r]!);
    }
  }

  const topTracks = dedupeById(interleaved).slice(0, 30);
  const topAlbums = dedupeById(bundles.flatMap((b) => b.albums.slice(0, 3))).slice(0, 20);
  const topArtists = dedupeById(
    bundles.map((b) => b.artist).filter((a): a is Artist => Boolean(a && a.artwork)),
  ).slice(0, 14);

  return { topTracks, topAlbums, topArtists, indie, night, synth, alt };
}

export async function searchCatalog(query: string): Promise<{ tracks: Track[]; albums: Album[]; artists: Artist[] }> {
  const q = query.trim();
  if (!q) return { tracks: [], albums: [], artists: [] };

  // Mirror Novcept-PC/electron/main.cjs: YouTube Music Songs + Videos AND Deezer Tracks (rank-sorted) + Albums + Artists
  const [ytSongs, ytVideos, dzTracks, albums, artists] = await Promise.all([
    ytmSearchTracks(q, "EgWKAQIIAWoMEAMQBBAJEAoQBRAV"),
    ytmSearchTracks(q, "EgWKAQIQAWoMEAMQBBAJEAoQBRAV"),
    dzSearchTracks(q, 24),
    dzSearchAlbums(q, 14),
    dzSearchArtists(q, 10),
  ]);

  const merged: Track[] = [];
  const seenKeys = new Set<string>();
  const addTrack = (t: Track) => {
    if (!t?.title) return;
    const norm = `${t.title.toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]/g, "").slice(0, 28)}::${t.artist
      .toLowerCase()
      .split(/,|&|feat/i)[0]!
      .replace(/[^a-z0-9\u0400-\u04ff]/g, "")
      .slice(0, 18)}`;
    if (t.videoId && seenKeys.has(`vid:${t.videoId}`)) return;
    if (seenKeys.has(norm)) return;
    seenKeys.add(norm);
    if (t.videoId) seenKeys.add(`vid:${t.videoId}`);
    merged.push(t);
  };

  // Prioritize YouTube Music Official Songs FIRST (#1 is always the real original hit, e.g. Sia - Snowman!),
  // then interleave popularity-ranked Deezer tracks, then YTM remixes/videos.
  if (ytSongs[0]) addTrack(ytSongs[0]);
  if (ytSongs[1]) addTrack(ytSongs[1]);

  const maxLead = Math.max(ytSongs.length, dzTracks.length);
  for (let i = 0; i < maxLead; i++) {
    if (ytSongs[i]) addTrack(ytSongs[i]!);
    if (dzTracks[i]) addTrack(dzTracks[i]!);
  }
  for (const v of ytVideos) addTrack(v);

  return { tracks: merged.slice(0, 40), albums, artists };
}

export async function fetchAlbumDetail(id: string, fallback?: Album): Promise<{ album: Album; tracks: Track[] }> {
  const numId = id.replace(/^dz-alb-/, "");
  if (/^\d+$/.test(numId)) {
    try {
      const data = await fetchJson<any>(`https://api.deezer.com/album/${numId}`);
      const album = mapDzAlbum(data);
      const tracks = (data?.tracks?.data || []).map((t: any) =>
        mapDzTrack({
          ...t,
          album: {
            id: data.id,
            title: data.title,
            cover_xl: data.cover_xl,
            cover_big: data.cover_big,
            cover_medium: data.cover_medium,
          },
        }),
      );
      return { album, tracks };
    } catch {
      // fallback
    }
  }
  const tracks = await dzSearchTracks(`${fallback?.artist || ""} ${fallback?.title || id}`, 16);
  return {
    album: fallback || { id, title: tracks[0]?.album || "Album", artist: tracks[0]?.artist || "", artwork: tracks[0]?.artwork || "" },
    tracks,
  };
}

export async function fetchArtistDetail(
  id: string,
  fallback?: Artist,
): Promise<{ artist: Artist; topTracks: Track[]; albums: Album[]; related: Artist[] }> {
  let numId = id.replace(/^dz-art-/, "");
  if (!/^\d+$/.test(numId)) {
    const name = fallback?.name || id;
    const found = await dzSearchArtists(name, 1);
    if (found[0]?.deezerId) numId = String(found[0].deezerId);
  }

  if (/^\d+$/.test(numId)) {
    try {
      const [info, topRes, albRes, relRes] = await Promise.all([
        fetchJson<any>(`https://api.deezer.com/artist/${numId}`),
        fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${numId}/top?limit=25`).catch(() => ({ data: [] })),
        fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${numId}/albums?limit=30`).catch(() => ({ data: [] })),
        fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${numId}/related?limit=12`).catch(() => ({ data: [] })),
      ]);
      const artist = mapDzArtist(info);
      const topTracks = (topRes.data || []).map(mapDzTrack);
      const albums = (albRes.data || []).map((a: any) =>
        mapDzAlbum({ ...a, artist: { id: info.id, name: info.name } }),
      );
      const related = (relRes.data || []).map(mapDzArtist);
      return { artist, topTracks, albums, related };
    } catch {
      // fallback
    }
  }

  const name = fallback?.name || id;
  const [topTracks, albums] = await Promise.all([dzSearchTracks(name, 16), dzSearchAlbums(name, 10)]);
  return {
    artist: fallback || { id, name, artwork: topTracks[0]?.artwork || "" },
    topTracks,
    albums,
    related: [],
  };
}

export async function fetchRadioTracks(seed: {
  artistId?: string;
  artist?: string;
  query?: string;
  radioId?: number;
}): Promise<Track[]> {
  try {
    if (seed.radioId) {
      const res = await fetchJson<{ data?: any[] }>(`https://api.deezer.com/radio/${seed.radioId}/tracks?limit=35`);
      if (res.data?.length) return res.data.map(mapDzTrack);
    }
    if (seed.artistId?.startsWith("dz-art-")) {
      const numId = seed.artistId.replace(/^dz-art-/, "");
      const res = await fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${numId}/radio?limit=25`);
      if (res.data?.length) return res.data.map(mapDzTrack);
    }
    if (seed.artist) {
      const found = await dzSearchArtists(seed.artist, 1);
      if (found[0]?.deezerId) {
        const res = await fetchJson<{ data?: any[] }>(`https://api.deezer.com/artist/${found[0].deezerId}/radio?limit=25`);
        if (res.data?.length) return res.data.map(mapDzTrack);
      }
      return dzSearchTracks(seed.artist, 16);
    }
    if (seed.query) return dzSearchTracks(seed.query, 20);
  } catch {
    // ignore
  }
  return [];
}
