import { youtube } from "../src/services/youtube.ts";
const yt = await youtube();
let feed: any = await yt.music.getHomeFeed();
const titles: string[] = [];
for (let page = 0; page < 5; page++) {
  for (const s of feed.sections ?? []) titles.push(`${s.header?.title?.toString?.()} (${s.contents?.length}, ${s.contents?.[0]?.item_type ?? s.contents?.[0]?.type})`);
  if (!feed.has_continuation) break;
  try { feed = await feed.getContinuation(); } catch (e: any) { titles.push("continuation error: " + e.message.slice(0, 60)); break; }
}
console.log(titles.join("\n"));
const explore: any = await yt.music.getExplore().catch((e: any) => ({ err: e.message }));
console.log("explore sections:", explore.sections?.map((s: any) => s.header?.title?.toString?.()).join(" | ") ?? explore.err);
const moods: any = await (yt.music as any).getMoodsAndGenres?.().catch((e: any) => ({ err: e.message }));
console.log("moods:", JSON.stringify(moods)?.slice(0, 200));
