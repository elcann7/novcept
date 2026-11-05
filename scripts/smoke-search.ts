import { explore, search } from "../src/services/youtube.ts";
for (const q of ["Barbie Bandar Qaqaş Avtoş", "Miri Yusif"]) {
  const r = await search(q);
  console.log("\n==", q, "| top:", r.top?.type, r.top?.type === "track" ? r.top.track.title : r.top?.collection.title);
  console.log(r.songs.slice(0, 5).map((t) => `${t.title} — ${t.artists.map((a) => a.name).join(",")}`).join("\n"));
  console.log("artists", r.artists.length, "albums", r.albums.length, "playlists", r.playlists.length);
}
console.log("explore:", (await explore()).map((s) => `${s.title}(${s.items.length})`).join(" | "));
