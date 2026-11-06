import * as mod from "./engine.ts";
const engine: any = (mod as any).default?.default ?? (mod as any).default;
import { players } from "./fake-audio.ts";
const tick = () => new Promise((r) => setTimeout(r, 5));
const states: any[] = [];
engine.addListener("onState", (s: any) => states.push(s));
let ok = true; const check = (c: boolean, m: string) => { console.log(c ? "ok  " : "FAIL", m); if (!c) ok = false; };

// 1) load A
const pa = engine.load({ uri: "A" }, 0, true); await tick();
const A = players[0]; A.dur = 267; A.emit(); const durA = await pa;
check(durA === 267 && A.playing, "A loads and plays");

// 2) load B: A's late status must not leak in
const pb = engine.load({ uri: "B" }, 0, true); await tick();
const B = players[1];
A.time = 266; A.emit(); // stale status from the old song
check(A.removed, "old player released on load");
B.dur = 178; B.emit(); const durB = await pb;
const last = states[states.length - 1];
check(durB === 178 && last.duration === 178 && last.position < 1, "B reports its own length, not A's");

// 3) crossfade B -> C
B.time = 170; B.emit();
const pc = engine.crossfadeTo({ uri: "C" }, 0.2); await tick();
const C = players[2];
check(C.volume === 0 && !C.playing, "C waits silent while loading");
C.dur = 200; C.emit(); await pc;
check(C.playing, "C starts");
await new Promise((r) => setTimeout(r, 400));
check(B.removed && C.volume === 1, "fade done: B released, C full volume");
const n = states.length; B.time = 178; B.emit(); check(states.length === n, "released B emits nothing");

// 4) seek while a blend is still loading drops the blend
C.time = 190; C.emit();
const pd = engine.crossfadeTo({ uri: "D" }, 0.2); await tick();
const Dp = players[3];
await engine.seek(150);
Dp.dur = 210; Dp.emit(); const r = await pd;
check(r === -1 && Dp.removed && !Dp.playing && C.time === 150, "seek cancels the pending blend, C stays");
console.log(ok ? "ALL OK" : "SOME FAILED");
