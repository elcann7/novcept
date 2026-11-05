import { buildForYou, tasteSeeds } from "../src/services/forYou";
import { search } from "../src/services/youtube";
const a = (await search("The Weeknd Blinding Lights")).songs[0]!;
const b = (await search("Miri Yusif")).songs[0]!;
const c = (await search("Dua Lipa Levitating")).songs[0]!;
const now = Date.now();
const plays = {
  [a.artists[0]!.name]: { count: 6, seed: a, last: now },
  [b.artists[0]!.name]: { count: 3, seed: b, last: now },
};
const skips = { [c.artists[0]!.name]: 4 };
const seeds = tasteSeeds(plays, [a, b], [], skips);
console.log("seeds:", seeds.map((t) => `${t.title} - ${t.artists[0]?.name}`).join(" | "));
const t0 = Date.now();
const list = await buildForYou(seeds, [a, b], plays, skips);
console.log(list.length, "tracks in", Date.now() - t0, "ms");
console.log(list.slice(0, 12).map((t) => `${t.title} - ${t.artists[0]?.name}`).join("\n"));
