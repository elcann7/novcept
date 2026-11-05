import { playlist, homeFeed, explore } from "../src/services/youtube.ts";
for (const id of ["PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i", "PL4fGSI1pDJn5kI81J1fYWK5eZRl1zJ5kM", "PL4fGSI1pDJn6O1LS0XSdF3RyO0Rq_LDeI"]) {
  try { const p = await playlist(id); console.log(id, p.title, p.tracks.length, p.tracks.slice(0, 5).map((t) => `${t.title} - ${t.artists[0]?.name}`).join(" | ")); }
  catch (e) { console.log(id, "ERR", (e as Error).message.slice(0, 100)); }
}
const feed = await homeFeed(); console.log("home", feed.map((s) => `${s.title}(${s.items.length})`).join(", "));
const ex = await explore(); console.log("explore", ex.map((s) => `${s.title}(${s.items.length})`).join(", "));
