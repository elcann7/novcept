// drives the play-session tracker with a fake engine feed (1 update per second).
// run: npx tsx scripts/sim/play-session.mts
import { PlaySessionTracker, type PlayRow } from "../../src/services/playSession.ts";

const track = (id: string, name: string, s: number) => ({ id, title: name, artists: [{ id: `ar-${id}`, name: `Artist ${id}` }], durationMs: s * 1000, artwork: "" });
const A = track("A", "Song A", 100);
const B = track("B", "Song B", 200);
const C = track("C", "Song C", 200);

const rows: PlayRow[] = [];
let pending: PlayRow | null = null;
let clock = 1_000_000;
const tracker = new PlaySessionTracker({ write: (r) => rows.push(r), pending: (r) => (pending = r) }, () => clock);

let cur = { t: A, key: "0:A" };
let pos = 0;
const tick = (seconds: number, playing = true) => {
  for (let i = 0; i < seconds; i++) {
    clock += 1000;
    if (playing) pos += 1;
    tracker.state(cur.t, cur.key, pos, playing);
  }
};
const switchTo = (t: typeof A, key: string, start = 0) => {
  // the store's index moved (crossfade finished / next pressed)
  cur = { t, key };
  pos = start;
  tracker.sync(key);
};

tracker.state(A, "0:A", 0, true);
tick(40); // A: 40 s
pos += 60; tracker.state(A, "0:A", pos, true); // seek forward 60 s: must not count
switchTo(B, "1:B", 1); // crossfade to B (B's first second overlapped)
tracker.state(B, "1:B", 1, true);
tick(7); // B at 8 s
switchTo(C, "2:C"); // user skips B
tracker.state(C, "2:C", 0, true);
tick(20); // C 20 s
tracker.toBackground(); // pending snapshot, session stays open
const snap = pending as PlayRow | null;
tick(0);
tracker.toForeground();
tick(15); // C 15 s more
tracker.end(); // queue ends

let ok = true;
const check = (c: boolean, m: string) => { console.log(c ? "ok  " : "FAIL", m); if (!c) ok = false; };
console.log(rows.map((r) => `${r.trackId} listened=${r.listenedMs / 1000}s skipped=${r.skipped}`).join("\n"));
const by = (id: string) => rows.filter((r) => r.trackId === id);
check(rows.length === 3, "exactly 3 rows, no duplicates");
check(by("A").length === 1 && Math.abs(by("A")[0].listenedMs - 40000) <= 1000 && by("A")[0].skipped === 0, "A ~40 s written (seek not counted), not a skip");
check(by("B").length === 1 && by("B")[0].skipped === 1 && Math.abs(by("B")[0].listenedMs - 7000) <= 1000, "B written as skipped (~7-8 s)");
check(by("C").length === 1 && Math.abs(by("C")[0].listenedMs - 35000) <= 1000, "C ~35 s written across background/resume");
check(snap?.trackId === "C" && Math.abs(snap.listenedMs - 20000) <= 1000, "background persisted the partial C session (~20 s)");
check(pending === null, "pending cleared after resume/end");

// a 3 s accidental play and a 4 s skip are dropped
const tracker2rows: PlayRow[] = [];
const t2 = new PlaySessionTracker({ write: (r) => tracker2rows.push(r), pending: () => {} }, () => clock);
t2.state(A, "x", 0, true); for (let i = 1; i <= 4; i++) t2.state(A, "x", i, true); t2.end();
check(tracker2rows.length === 0, "play shorter than 5 s is dropped");
console.log(ok ? "ALL OK" : "SOME FAILED");
process.exit(ok ? 0 : 1);
