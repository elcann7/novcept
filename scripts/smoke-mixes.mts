import { buildMixes } from "../src/services/mixes";
import { search } from "../src/services/youtube";
const history = (await search("Miri Yusif")).songs.slice(0, 3).concat((await search("Semicenk")).songs.slice(0, 2));
for (const mix of await buildMixes(history, [])) console.log(mix.title, "|", mix.subtitle, "|", mix.tracks.length, "tracks |", mix.tracks.slice(1, 4).map((t) => t.title).join(", "));
console.log("-- no history --");
for (const mix of await buildMixes([], [])) console.log(mix.title, "|", mix.subtitle, "|", mix.tracks.length);
