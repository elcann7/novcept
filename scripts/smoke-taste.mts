import { buildForYou, tasteSeeds } from "../src/services/forYou";
import { wantedBy, artistUnwanted } from "../src/services/taste";
import { search, upNext } from "../src/services/youtube";
const weeknd = (await search("The Weeknd Blinding Lights")).songs[0]!;
const now = Date.now();
const base = { disliked: {}, artistDislikes: {}, avoid: {}, skips: {}, artistPlays: { "The Weeknd": { count: 6, seed: weeknd, last: now } } } as any;
const before = await buildForYou(tasteSeeds(base.artistPlays, [weeknd], [], base), [weeknd], base);
// dislike the first recommendation, learn its neighbours like the app does
const bad = before[0]!;
const near = (await upNext(bad.id)).filter((t) => t.id !== bad.id).slice(0, 12);
const taste = { ...base, disliked: { [bad.id]: { track: bad, at: now } }, artistDislikes: { [bad.artists[0]!.name]: 1 }, avoid: Object.fromEntries(near.map((t) => [t.id, 1])) };
const after = await buildForYou(tasteSeeds(taste.artistPlays, [weeknd], [], taste), [weeknd], taste);
console.log("disliked:", bad.title, "-", bad.artists[0]?.name);
console.log("still recommended:", after.some((t) => t.id === bad.id), "| same artist left:", after.filter((t) => t.artists[0]?.name === bad.artists[0]?.name).length, "| artist unwanted:", artistUnwanted(bad.artists[0]!.name, taste));
const nearIds = new Set(near.map((t) => t.id));
const rank = (list: any[]) => list.map((t, i) => (nearIds.has(t.id) ? i : -1)).filter((i) => i >= 0);
console.log("its neighbours at positions before:", rank(before).join(","), "after:", rank(after).join(","));
console.log("wanted(bad) =", wantedBy(taste)(bad));
