import { players } from "./fake-audio.ts";
const tick = () => new Promise((r) => setTimeout(r, 5));
let ok = true; const check = (c: boolean, m: string) => { console.log(c ? "ok  " : "FAIL", m); if (!c) ok = false; };
const load = async () => (await import("./engine.ts?" + Math.random())) as any;
let engine: any = (await load()).default;
engine = engine.default ?? engine;
const p1 = engine.load({ uri: "A" }, 0, true); await tick(); players[0].dur = 200; players[0].emit(); await p1;
check(players[0].playing, "A plays");
// a reload of the file creates a new engine: the old song must stop
let engine2: any = (await load()).default; engine2 = engine2.default ?? engine2;
check(!players[0].playing && players[0].removed, "reload silences the old engine's song");
const p2 = engine2.load({ uri: "B" }, 0, true); await tick(); players[1].dur = 180; players[1].emit(); await p2;
// a blend loading, then the user picks another song: no leftovers, no hang
const pc = engine2.crossfadeTo({ uri: "C" }, 0.2); await tick();
const t0 = Date.now();
const pd = engine2.load({ uri: "D" }, 0, true); await tick(); players[3].dur = 150; players[3].emit(); await pd;
const rc = await pc;
check(rc === -1 && Date.now() - t0 < 1000, "pending blend dropped at once");
const audible = players.filter((p: any) => p.playing && !p.removed).map((p: any) => p.src);
check(audible.length === 1 && audible[0] === "D", "only D is playing: " + audible.join(","));
console.log(ok ? "ALL OK" : "SOME FAILED");
