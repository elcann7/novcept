import { search } from "../src/services/youtube.ts";
import { lyricsFor, activeLine } from "../src/services/lyrics.ts";
for (const q of ["The Weeknd Blinding Lights", "Miri Yusif Bilməm", "Rauf Faik Childhood", "Semicenk Düşer Aklıma"]) {
  const t = (await search(q)).songs[0];
  const l = await lyricsFor(t);
  console.log(q, "→", t.title, "|", l ? `synced:${l.synced?.length ?? 0} plain:${l.plain ? "yes" : "no"} line@60s: ${l.synced ? l.synced[activeLine(l.synced, 60000)]?.text : ""}` : "none");
}
