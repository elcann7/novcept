// simulation of the sync engine against a fake supabase. run: npx tsx scripts/sim/sync.mts
// covers: offline mutations -> sign-in merge -> flush, last-write-wins, idempotent re-flush,
// two devices converging, deletes, plays union, profile + avatar, permanent errors, backoff.
import { SyncEngine } from "../../src/backend/sync/engine";
import { diffLikes, diffPlaylists, diffProfile } from "../../src/backend/sync/diff";
import { playClientId, playlistCloudId, toUuid } from "../../src/backend/sync/ids";
import type { LocalAdapter, LocalProfile, PlayRow, SyncPlaylist, Track } from "../../src/backend/sync/types";
import { FakeServer } from "./fake-supabase";

let failed = 0;
const check = (ok: boolean, message: string) => {
  console.log(ok ? "ok  " : "FAIL", message);
  if (!ok) failed++;
};
const section = (name: string) => console.log(`\n== ${name}`);

const track = (id: string, artist = "Artist " + id): Track => ({
  id,
  title: "Song " + id,
  artists: [{ id: "UC" + id, name: artist }],
  durationMs: 180_000,
  artwork: `https://img/${id}.jpg`,
});
const play = (trackId: string, startedAt: number, listenedMs = 60_000): PlayRow => ({
  trackId,
  title: "Song " + trackId,
  artist: "Artist " + trackId,
  artistId: "UC" + trackId,
  artwork: `https://img/${trackId}.jpg`,
  durationMs: 180_000,
  startedAt,
  listenedMs,
  skipped: 0,
});

/** one phone: the app's local storage (like the zustand stores), its sync engine, and the user's actions */
class Device {
  likes: Track[] = [];
  playlists: SyncPlaylist[] = [];
  plays: (PlayRow & { id: number })[] = [];
  profile: LocalProfile = { displayName: "Elcan", handle: "elcan", avatarUri: null };
  kv = new Map<string, string>();
  engine!: SyncEngine;
  private nextPlay = 1;
  private n = 0;

  constructor(
    readonly name: string,
    private server: FakeServer,
    private clock: { now: number },
  ) {}

  private adapter(): LocalAdapter {
    return {
      likes: () => this.likes,
      applyLikes: ({ add, remove }) => {
        this.likes = [...add, ...this.likes.filter((t) => !remove.includes(t.id))];
      },
      playlists: () => this.playlists,
      applyPlaylists: ({ upsert, remove }) => {
        const ids = new Set(upsert.map((p) => p.id));
        this.playlists = [...upsert, ...this.playlists.filter((p) => !ids.has(p.id) && !remove.includes(p.id))];
      },
      playKeys: () => this.plays.map((p) => ({ id: p.id, trackId: p.trackId, startedAt: p.startedAt })),
      maxPlayId: () => this.plays.reduce((m, p) => Math.max(m, p.id), 0),
      playsPage: (after, upTo, limit) => this.plays.filter((p) => p.id > after && p.id <= upTo).sort((a, b) => a.id - b.id).slice(0, limit),
      addPlays: (rows) => rows.forEach((r) => this.plays.push({ ...r, id: this.nextPlay++ })),
      profile: () => this.profile,
      applyProfile: (change) => {
        this.profile = { ...this.profile, ...change };
      },
    };
  }

  /** the app starts (signed out or not): the engine exists, but only syncs for a user */
  boot(uid: string) {
    this.engine = new SyncEngine({
      client: this.server.client(uid),
      local: this.adapter(),
      kv: { get: (k) => this.kv.get(k) ?? null, set: (k, v) => void this.kv.set(k, v) },
      now: () => this.clock.now,
      readFile: async () => new Uint8Array([1, 2, 3]),
    });
  }
  signIn(uid: string) {
    this.engine.activate(uid);
  }

  // ---- the user's actions: mutate local storage, then the runtime turns the change into ops ----
  like(t: Track) {
    const prev = this.likes;
    this.likes = [t, ...this.likes];
    diffLikes(prev, this.likes, this.clock.now).forEach((op) => this.engine.enqueue(op));
  }
  unlike(id: string) {
    const prev = this.likes;
    this.likes = this.likes.filter((t) => t.id !== id);
    diffLikes(prev, this.likes, this.clock.now).forEach((op) => this.engine.enqueue(op));
  }
  private setPlaylists(next: SyncPlaylist[]) {
    const prev = this.playlists;
    this.playlists = next;
    diffPlaylists(prev, next, this.clock.now).forEach((op) => this.engine.enqueue(op));
  }
  createPlaylist(name: string, tracks: Track[] = []) {
    const p: SyncPlaylist = { id: `pl-${this.name}-${++this.n}`, name, tracks, createdAt: this.clock.now, updatedAt: this.clock.now };
    this.setPlaylists([p, ...this.playlists]);
    return p.id;
  }
  editPlaylist(id: string, change: (p: SyncPlaylist) => SyncPlaylist) {
    this.setPlaylists(this.playlists.map((p) => (p.id === id ? { ...change(p), updatedAt: this.clock.now } : p)));
  }
  deletePlaylist(id: string) {
    this.setPlaylists(this.playlists.filter((p) => p.id !== id));
  }
  addPlay(row: PlayRow) {
    this.plays.push({ ...row, id: this.nextPlay++ });
    this.engine.enqueue({ kind: "play", at: row.startedAt, row });
  }
  setProfile(change: Partial<LocalProfile>) {
    const prev = this.profile;
    this.profile = { ...prev, ...change };
    diffProfile(prev, this.profile, this.clock.now).forEach((op) => this.engine.enqueue(op));
  }
  sync(force = true) {
    return this.engine.sync(force);
  }
}

const advance = (s: number) => {
  clock.now += s * 1000;
};
const UID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const rows = (server: FakeServer, table: string) => server.tables[table]!;
const liveLikes = (server: FakeServer) => rows(server, "likes").filter((r) => !r.deleted_at).map((r) => r.video_id).sort();

const clock = { now: Date.UTC(2026, 10, 30, 12, 0, 0) };
// ---------------------------------------------------------------------------
section("ids");
check(toUuid("pl-abc") === toUuid("pl-abc") && toUuid("pl-abc") !== toUuid("pl-abd"), "toUuid is deterministic and distinct");
check(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(toUuid("x")), "toUuid has uuid shape");
check(playlistCloudId(UID) === UID, "a real uuid playlist id is kept");
check(playClientId("v1", 1000) === playClientId("v1", 1000) && playClientId("v1", 1000) !== playClientId("v1", 1001), "play client id depends on track and start time");

// ---------------------------------------------------------------------------
section("1. a phone with data signs in offline, keeps working, then goes online");
{
  const server = new FakeServer(clock);
  server.signUp(UID, "elcan@example.com");
  const A = new Device("A", server, clock);
  // data from before the account existed
  A.likes = [track("l3"), track("l2"), track("l1")];
  A.playlists = [{ id: "pl-old-1", name: "Old mix", tracks: [track("l1"), track("p2")], createdAt: clock.now - 9e6, updatedAt: clock.now - 9e6 }];
  A.plays = [play("l1", clock.now - 5e6), play("l2", clock.now - 4e6), play("p2", clock.now - 3e6)].map((p, i) => ({ ...p, id: i + 1 }));
  A.boot(UID);
  A.signIn(UID);

  server.online = false;
  let r = await A.sync();
  check(!r.ok && r.retryIn > 0, `offline sign-in sync fails and backs off (${r.retryIn} ms)`);
  // offline mutations
  A.like(track("l4"));
  A.unlike("l2");
  A.createPlaylist("Road", [track("l4")]);
  A.editPlaylist("pl-old-1", (p) => ({ ...p, name: "Old mix (renamed)" }));
  A.addPlay(play("l4", clock.now - 1000));
  check(A.engine.pending >= 4, `offline mutations are queued (${A.engine.pending} ops pending)`);
  check(rows(server, "likes").length === 0, "nothing reached the server while offline");

  server.online = true;
  // backoff holds the next normal attempt, a forced one goes through
  const held = await A.sync(false);
  check(!held.ok, "a non-forced attempt waits for the backoff");
  r = await A.sync();
  check(r.ok && r.pending === 0, "sync after reconnect succeeds and empties the outbox");
  check(liveLikes(server).join() === "l1,l3,l4", `server likes = local likes (${liveLikes(server).join()})`);
  check(rows(server, "likes").find((x) => x.video_id === "l2")?.deleted_at, "offline unlike became a tombstone");
  const pls = rows(server, "playlists");
  check(pls.length === 2, "both playlists uploaded");
  check(pls.find((p) => p.id === playlistCloudId("pl-old-1"))?.title === "Old mix (renamed)", "pre-existing playlist uploaded with its offline rename");
  check(rows(server, "playlist_tracks").filter((x) => x.playlist_id === playlistCloudId("pl-old-1")).map((x) => x.video_id).join() === "l1,p2", "playlist tracks in order");
  check(rows(server, "plays").length === 4, "all 4 plays uploaded (3 existing + 1 offline)");
  check(rows(server, "tracks").length >= 5, "track metadata cache filled");
  check(A.likes.map((t) => t.id).join() === "l4,l3,l1", "local likes untouched by the sync");
  check(A.playlists.length === 2 && A.plays.length === 4, "local playlists and plays untouched (nothing lost)");

  // ---------------------------------------------------------------------------
  section("2. idempotent re-flush");
  // crash after sending, before the ack: the same ops are still in the outbox
  for (const op of ([{ kind: "like", at: clock.now - 2000, track: track("l4") }, { kind: "playlist", at: clock.now, id: "pl-old-1" }, { kind: "play", at: 0, row: play("l1", clock.now - 5e6) }] as const)) A.engine.enqueue(op as any);
  r = await A.sync();
  const stable = rows(server, "plays").length === 4 && rows(server, "playlist_tracks").length === 3 && rows(server, "likes").length === 4;
  check(r.ok && stable, "re-sending the same ops adds no duplicate rows (plays 4, playlist_tracks 3, likes 4)");
  const again = server.calls.length;
  r = await A.sync();
  check(r.ok && server.calls.slice(again).every((c) => c.startsWith("select:")), "an idle sync only reads (no writes)");

  // ---------------------------------------------------------------------------
  section("3. a second phone with its own data signs in to the same account (merge, nothing lost)");
  const B = new Device("B", server, clock);
  B.likes = [track("b2"), track("l1")]; // l1 is shared with A
  B.playlists = [{ id: "pl-b-1", name: "B only", tracks: [track("b2")], createdAt: clock.now, updatedAt: clock.now }];
  B.plays = [play("b2", clock.now - 2e6), play("l1", clock.now - 5e6)].map((p, i) => ({ ...p, id: i + 1 })); // second one = same listen as A's
  B.profile = { displayName: "Elcan B", handle: "elcan", avatarUri: null };
  B.boot(UID);
  B.signIn(UID);
  advance(60);
  r = await B.sync();
  check(r.ok, "B signs in and syncs");
  check(B.likes.map((t) => t.id).sort().join() === "b2,l1,l3,l4", `B has the union of likes (${B.likes.map((t) => t.id).sort().join()})`);
  check(!B.likes.some((t) => t.id === "l2"), "B did not get A's unliked song");
  check(B.playlists.length === 3, `B has 3 playlists (${B.playlists.map((p) => p.name).join(" | ")})`);
  check(B.playlists.some((p) => p.name === "Old mix (renamed)" && p.tracks.length === 2), "A's playlist arrived with its tracks");
  check(B.plays.length === 5, `B plays = union by client id, shared listen not duplicated (${B.plays.length})`);
  check(rows(server, "plays").length === 5 && liveLikes(server).join() === "b2,l1,l3,l4", "server holds the union too");
  check(rows(server, "playlists").filter((p) => !p.deleted_at).length === 3, "B's local-only playlist reached the server");

  advance(60);
  r = await A.sync();
  check(r.ok && A.likes.map((t) => t.id).sort().join() === "b2,l1,l3,l4", "A pulls B's like");
  check(A.playlists.some((p) => p.name === "B only"), "A pulls B's playlist");
  check(A.plays.length === 5, "A pulls B's play (5 total)");

  // ---------------------------------------------------------------------------
  section("4. last write wins");
  const shared = A.playlists.find((p) => p.name === "Old mix (renamed)")!.id;
  const sharedB = B.playlists.find((p) => p.name === "Old mix (renamed)")!.id;
  advance(60);
  // both rename while offline; B edits later than A, but A comes online last
  server.online = false;
  A.editPlaylist(shared, (p) => ({ ...p, name: "A says" }));
  advance(30);
  B.editPlaylist(sharedB, (p) => ({ ...p, name: "B says (later)" }));
  advance(30);
  server.online = true;
  await B.sync();
  await A.sync(); // A's older write arrives last
  check(rows(server, "playlists").find((p) => p.id === playlistCloudId(sharedB))?.title === "B says (later)", "the older rename arriving later does not win");
  check(A.playlists.find((p) => p.id === shared)?.name === "B says (later)", "A converged to the later write");
  advance(60);
  await B.sync();
  check(B.playlists.find((p) => p.id === sharedB)?.name === "B says (later)", "B kept its own write");

  // unlike (later) vs like (earlier) from two devices
  advance(60);
  server.online = false;
  B.like(track("race"));
  advance(10);
  A.like(track("race"));
  advance(10);
  A.unlike("race"); // the last action on any device
  advance(10);
  server.online = true;
  await A.sync();
  await B.sync(); // B's older like arrives after A's newer unlike
  check(liveLikes(server).includes("race") === false, "an older like arriving late does not undo a newer unlike");
  advance(60);
  await B.sync();
  check(!B.likes.some((t) => t.id === "race"), "B drops the song the other device unliked later");

  // ---------------------------------------------------------------------------
  section("5. deletes propagate and do not come back");
  advance(60);
  const doomed = A.createPlaylist("Temp", [track("t1")]);
  await A.sync();
  advance(60);
  await B.sync();
  check(B.playlists.some((p) => p.name === "Temp"), "B received the new playlist");
  advance(60);
  A.deletePlaylist(doomed);
  await A.sync();
  advance(60);
  await B.sync();
  check(!B.playlists.some((p) => p.name === "Temp"), "delete reached B");
  await A.sync();
  await B.sync();
  check(!A.playlists.some((p) => p.name === "Temp") && !B.playlists.some((p) => p.name === "Temp"), "deleted playlist is not resurrected by later syncs");
  check(rows(server, "playlists").find((p) => p.title === "Temp")?.deleted_at, "server keeps a tombstone");
  advance(60);
  A.unlike("l3");
  await A.sync();
  advance(60);
  await B.sync();
  check(!B.likes.some((t) => t.id === "l3"), "unlike propagates to B");

  // ---------------------------------------------------------------------------
  section("6. profile and avatar");
  advance(60);
  A.setProfile({ displayName: "Elcan S", handle: "elcan.s", avatarUri: "file:///photo.jpg" });
  await A.sync();
  const prof = rows(server, "profiles")[0]!;
  check(prof.display_name === "Elcan S" && prof.handle === "elcan.s", `profile edit reached the cloud (${prof.display_name} @${prof.handle})`);
  check(prof.avatar_url?.includes(`/avatars/${UID}/avatar.jpg`), `avatar stored under avatars/<uid>/avatar.jpg -> ${prof.avatar_url}`);
  check(server.files.has(`avatars/${UID}/avatar.jpg`), "file uploaded to the bucket");
  check(A.profile.avatarUri === "file:///photo.jpg", "local keeps its own photo file");
  advance(60);
  await B.sync();
  check(B.profile.displayName === "Elcan S" && B.profile.handle === "elcan.s", "B follows the profile");
  check(B.profile.avatarUri === prof.avatar_url, "B gets the avatar url");
  await A.sync();
  check(A.profile.avatarUri === "file:///photo.jpg", "A does not replace its own photo with the url it uploaded");

  // ---------------------------------------------------------------------------
  section("7. a permanent error does not block the queue; retryable errors back off");
  server.signUp("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "someone@example.com");
  server.tables.profiles![1]!.handle = "taken.handle";
  advance(60);
  A.setProfile({ handle: "taken.handle" });
  A.like(track("after-bad"));
  r = await A.sync();
  check(liveLikes(server).includes("after-bad"), "ops after a failing profile op still go through");
  check(A.profile.handle === "elcan.s", `handle conflict: the phone follows the cloud's handle (${A.profile.handle})`);
  check(A.engine.pending === 0, "the failed op was dropped, outbox empty");
  check(A.engine.handleRejected === "taken.handle", "the refused handle is remembered for the edit screen");
  server.online = false;
  A.like(track("x1"));
  const f1 = await A.sync();
  const f2 = await A.sync();
  const f3 = await A.sync(false);
  check(!f1.ok && !f2.ok && f2.retryIn >= f1.retryIn * 1.5, `backoff grows (${f1.retryIn} -> ${f2.retryIn} ms)`);
  check(!f3.ok, "no request while backing off");
  server.online = true;
  advance(600);
  check((await A.sync(false)).ok, "after the delay the queue flushes by itself");

  // ---------------------------------------------------------------------------
  section("8. sign out and another account");
  A.engine.deactivate();
  A.like(track("while-out"));
  check(A.engine.pending === 0, "signed out: nothing is queued");
  const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  A.boot(OTHER);
  A.signIn(OTHER);
  await A.sync();
  check(rows(server, "likes").filter((x) => x.user_id === OTHER && !x.deleted_at).length === A.likes.length, "a second account on the same phone receives the phone's data");
  check(rows(server, "likes").filter((x) => x.user_id === UID).length > 0, "the first account's data stays where it was");
}

console.log(failed ? `\n${failed} FAILED` : "\nall sync checks passed");
process.exit(failed ? 1 : 0);
