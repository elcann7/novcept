import { importPlaylist } from "../src/services/importer";
for (const link of [
  "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
  "https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb",
]) {
  const t = Date.now();
  const r = await importPlaylist(link);
  console.log(`${r.service}: "${r.name}" matched ${r.tracks.length}, missing ${r.missing.length} in ${((Date.now() - t) / 1000).toFixed(1)}s`);
  console.log("  e.g.", r.tracks.slice(0, 3).map((x) => `${x.title} — ${x.artists.map((a) => a.name).join(",")}`).join(" | "));
  if (r.missing.length) console.log("  missing:", r.missing.slice(0, 3).map((m) => `${m.title} — ${m.artist}`).join(" | "));
}
