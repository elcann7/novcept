// node scripts/smoke-youtube.ts: exercises the catalog against the real api
import { album, artist, homeFeed, playlist, search, upNext } from "../src/services/youtube.ts";
import { resolveStream } from "../src/services/stream.ts";

const ok = (label: string, value: unknown) => console.log(`✓ ${label}`, value);
const home = await homeFeed();
ok("home", home.map((s) => `${s.title}(${s.items.length})`).slice(0, 5).join(" | "));
const res = await search("Miri Yusif");
ok("search", { top: res.top?.type, songs: res.songs.length, artists: res.artists.length, albums: res.albums.length, playlists: res.playlists.length, first: res.songs[0] });
const radio = await upNext(res.songs[0].id);
ok("upNext", radio.slice(1, 5).map((t) => `${t.title} — ${t.artists.map((a) => a.name).join(", ")}`));
const ar = await artist(res.artists[0].id);
ok("artist", { title: ar.title, subtitle: ar.subtitle, art: ar.artwork.slice(0, 60), top: ar.tracks.length, shelves: ar.shelves?.map((s) => s.title) });
const al = await album(res.albums[0].id);
ok("album", { title: al.title, subtitle: al.subtitle, tracks: al.tracks.length, t0: al.tracks[0]?.title, art: al.artwork.slice(0, 50) });
const pl = await playlist(res.playlists[0].id);
ok("playlist", { title: pl.title, tracks: pl.tracks.length });
const st = await resolveStream(res.songs[0].id);
const probe = await fetch(st.url, { headers: { range: "bytes=0-99", "user-agent": "AppleCoreMedia/1.0.0.22D82 (iPhone; U; CPU OS 18_3_2 like Mac OS X; en_us)" } });
ok("stream", { client: st.client, mime: st.mimeType, len: st.contentLength, probe: probe.status, expiresInH: ((st.expiresAt - Date.now()) / 3600e3).toFixed(1) });
