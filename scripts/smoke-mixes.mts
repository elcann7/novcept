import { buildMixes, mixSeeds } from "../src/services/mixes";
import { search } from "../src/services/youtube";
const miri = (await search("Miri Yusif")).songs[0]!;
const semi = (await search("Semicenk")).songs[0]!;
const one = (await search("Dua Lipa")).songs[0]!;
const plays = {
  [miri.artists[0]!.name]: { count: 4, seed: miri, last: Date.now() },
  [semi.artists[0]!.name]: { count: 3, seed: semi, last: Date.now() },
  [one.artists[0]!.name]: { count: 1, seed: one, last: Date.now() }, // not enough yet
};
const seeds = mixSeeds(plays, []);
console.log("seeds:", seeds.map((s) => s.name).join(", "));
for (const mix of await buildMixes(seeds)) console.log(mix.title, "|", mix.subtitle, "|", mix.tracks.length, "tracks");
console.log("no history ->", mixSeeds({}, []).length, "mixes");
