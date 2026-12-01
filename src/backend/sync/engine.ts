// the sync engine: local-first. the phone's own storage stays the source of truth for the ui;
// this keeps a mirror of it in the cloud and merges what other devices wrote.
//
//   local change  -> enqueue(op) -> outbox (persisted) -> flush() -> supabase
//   sign-in/open  -> reconcile(): pull what changed, merge, queue what only exists here
//
// pure logic: no react native, no react. storage, the supabase client and the app's
// stores come in through `EngineDeps`, so scripts/sim/sync.mts can run it against a fake.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isUuid, playClientId, playlistCloudId, toUuid } from "./ids";
import type { KV, LocalAdapter, Op, OpBody, PlayRow, SyncPlaylist, SyncResult, Track } from "./types";

export interface EngineDeps {
  client: SupabaseClient;
  local: LocalAdapter;
  kv: KV;
  now?: () => number;
  /** bytes of a picked photo (a file uri on the phone, a blob url on the web) */
  readFile?: (uri: string) => Promise<ArrayBuffer | Uint8Array>;
  log?: (message: string, detail?: unknown) => void;
}

interface State {
  userId: string | null;
  seq: number;
  outbox: Op[];
  /** likes the cloud knows about and this phone agrees on */
  likesBase: string[];
  /** playlists the cloud knows about: cloud id -> updatedAt that was synced */
  playlistsBase: Record<string, number>;
  /** newest server stamp seen per table (pulls ask for "since then") */
  cursors: { likes: string | null; playlists: string | null; plays: number };
  /** rows a pull skipped because a local op was pending: looked at again next time */
  deferred: { likes: string[]; playlists: string[] };
  /** the first sign-in uploads the plays that already exist: up to this local row id, resumable */
  playsBulk: { max: number; cursor: number; done: boolean } | null;
  profileEditedAt: number;
  profileSeenAt: number;
  avatarRemote: string | null;
  avatarSent: string | null;
  failures: number;
  nextAttemptAt: number;
  lastError: string | null;
  /** the handle the cloud refused (taken by someone else); the edit-profile screen shows it until it is changed */
  handleRejected: string | null;
}

const KEY = "sync.state.v1";
const PAGE = 1000;
const CHUNK = 200;
const PLAY_CHUNK = 500;
const MAX_PULL_PAGES = 40;
const BACKOFF_BASE = 2_000;
const BACKOFF_MAX = 300_000;
/** same limits as the database checks */
const HANDLE_RE = /^[a-z0-9_.]{3,20}$/;

const fresh = (userId: string | null): State => ({
  userId,
  seq: 0,
  outbox: [],
  likesBase: [],
  playlistsBase: {},
  cursors: { likes: null, playlists: null, plays: 0 },
  deferred: { likes: [], playlists: [] },
  playsBulk: null,
  profileEditedAt: 0,
  profileSeenAt: 0,
  avatarRemote: null,
  avatarSent: null,
  failures: 0,
  nextAttemptAt: 0,
  lastError: null,
  handleRejected: null,
});

/** a failure: `retry` = try again later (network, server), otherwise this op can never succeed */
export class SyncError extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
    readonly code?: string,
  ) {
    super(message);
  }
}

function classify(error: { message?: string; code?: string; status?: number; statusCode?: string | number }, status?: number): SyncError {
  const http = Number(status ?? error.status ?? error.statusCode ?? 0);
  const retry = !http || http >= 500 || http === 429 || http === 408 || http === 401;
  return new SyncError(error.message ?? "request failed", retry, error.code || undefined);
}

const iso = (ms: number) => new Date(ms).toISOString();
const ms = (value: string | null | undefined) => (value ? Date.parse(value) : 0);
const isRemoteUrl = (uri: string) => /^https?:\/\//i.test(uri);

/** a supabase response -> its data, or a classified throw */
async function must<T>(request: PromiseLike<{ data: T; error: { message?: string; code?: string } | null; status?: number }>): Promise<T> {
  const response = await request;
  if (response.error) throw classify(response.error, response.status);
  return response.data;
}

const trackRow = (track: Track) => ({
  video_id: track.id,
  title: track.title,
  artists: track.artists,
  album: track.album ?? null,
  duration_ms: Math.round(track.durationMs || 0),
  square_art: track.artwork || null,
});

type TrackRowShape = {
  video_id: string;
  title: string;
  artists: Track["artists"] | null;
  album: Track["album"] | null;
  duration_ms: number | null;
  square_art: string | null;
};

const trackOf = (row: TrackRowShape): Track => ({
  id: row.video_id,
  title: row.title,
  artists: row.artists ?? [],
  ...(row.album ? { album: row.album } : null),
  durationMs: row.duration_ms ?? 0,
  artwork: row.square_art ?? "",
});

/** a play row carries only the first artist: that is all the listening log keeps */
const trackOfPlay = (row: PlayRow): Track => ({
  id: row.trackId,
  title: row.title,
  artists: row.artist ? [{ name: row.artist, ...(row.artistId ? { id: row.artistId } : null) }] : [],
  durationMs: row.durationMs,
  artwork: row.artwork,
});

export class SyncEngine {
  private state: State;
  private running: Promise<SyncResult> | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: EngineDeps) {
    this.now = deps.now ?? Date.now;
    this.state = this.load();
  }

  // ---------- state ----------

  private load(): State {
    try {
      const raw = this.deps.kv.get(KEY);
      if (raw) return { ...fresh(null), ...(JSON.parse(raw) as Partial<State>) };
    } catch {
      // unreadable state: start clean, the next reconcile rebuilds it from local + cloud
    }
    return fresh(null);
  }

  private save() {
    this.deps.kv.set(KEY, JSON.stringify(this.state));
  }

  private log(message: string, detail?: unknown) {
    this.deps.log?.(message, detail);
  }

  get userId() {
    return this.state.userId;
  }
  get active() {
    return this.state.userId !== null;
  }
  get pending() {
    return this.state.outbox.length;
  }
  get lastError() {
    return this.state.lastError;
  }
  get handleRejected() {
    return this.state.handleRejected;
  }
  clearHandleRejected() {
    if (this.state.handleRejected === null) return;
    this.state.handleRejected = null;
    this.save();
  }
  /** ms until the next attempt is allowed */
  get retryIn() {
    return Math.max(0, this.state.nextAttemptAt - this.now());
  }
  /** a copy of the queue (tests, diagnostics) */
  outbox(): Op[] {
    return this.state.outbox.map((op) => ({ ...op }));
  }

  /** start syncing for this user. a different user than last time starts from scratch: nothing of theirs carries over. */
  activate(userId: string) {
    if (this.state.userId !== userId) this.state = fresh(userId);
    this.save();
  }

  /** stop syncing and forget the sync bookkeeping (local data is the app's to keep or clear) */
  deactivate() {
    this.state = fresh(null);
    this.save();
  }

  // ---------- outbox ----------

  private keyOf(body: OpBody): string {
    switch (body.kind) {
      case "like":
      case "unlike":
        return `like:${body.track.id}`;
      case "playlist":
      case "playlist.delete":
        return `playlist:${playlistCloudId(body.id)}`;
      case "profile":
        return "profile";
      case "avatar":
        return "avatar";
      case "play":
        return `play:${playClientId(body.row.trackId, body.row.startedAt)}`;
    }
  }

  /** queue a local change. a newer op for the same thing replaces the older one. no-op when signed out. */
  enqueue(body: OpBody) {
    if (!this.state.userId) return;
    if (body.kind === "profile" || body.kind === "avatar") this.state.profileEditedAt = Math.max(this.state.profileEditedAt, body.at);
    const key = this.keyOf(body);
    const seq = ++this.state.seq;
    this.state.outbox = [...this.state.outbox.filter((op) => op.key !== key), { ...body, key, seq } as Op];
    this.save();
  }

  private ack(done: Op[]) {
    const seqs = new Set(done.map((op) => op.seq));
    this.state.outbox = this.state.outbox.filter((op) => !seqs.has(op.seq));
    this.save();
  }

  private pendingKeys(): Set<string> {
    return new Set(this.state.outbox.map((op) => op.key));
  }

  // ---------- one full pass ----------

  /**
   * reconcile (pull + merge), then flush. one at a time; honours the backoff unless `force`.
   * `push` skips the pull: right after a local change only the outbox needs to go out.
   */
  sync(force = false, push = false): Promise<SyncResult> {
    if (this.running) return this.running;
    this.running = this.pass(force, push).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private result(error?: string): SyncResult {
    return { ok: !error, pending: this.pending, retryIn: this.retryIn, ...(error ? { error } : null) };
  }

  private async pass(force: boolean, push: boolean): Promise<SyncResult> {
    if (!this.state.userId) return this.result();
    if (!force && this.retryIn > 0) return this.result(this.state.lastError ?? "waiting");
    try {
      const hadPending = this.pending > 0;
      if (!push) await this.reconcile();
      await this.flush();
      // a flush can lose a last-write-wins race, or deferred rows can be due: look once more
      if (!push && (hadPending || this.state.deferred.likes.length || this.state.deferred.playlists.length)) {
        await this.reconcile();
        await this.flush();
      }
      this.state.failures = 0;
      this.state.nextAttemptAt = 0;
      this.state.lastError = null;
      this.save();
      return this.result();
    } catch (error) {
      const err = error instanceof SyncError ? error : new SyncError(error instanceof Error ? error.message : String(error), true);
      this.state.failures += 1;
      this.state.lastError = err.message;
      this.state.nextAttemptAt = this.now() + Math.min(BACKOFF_MAX, BACKOFF_BASE * 2 ** (this.state.failures - 1));
      this.save();
      this.log("sync failed", err.message);
      return this.result(err.message);
    }
  }

  // ---------- pull + merge ----------

  private async fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null; status?: number }>, maxPages = 100): Promise<T[]> {
    const rows: T[] = [];
    for (let i = 0; i < maxPages; i++) {
      const data = (await must(page(i * PAGE, i * PAGE + PAGE - 1))) ?? [];
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    return rows;
  }

  private async fetchTracks(ids: string[]): Promise<Map<string, Track>> {
    const out = new Map<string, Track>();
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 100) {
      const rows = await must(this.deps.client.from("tracks").select("*").in("video_id", unique.slice(i, i + 100)));
      for (const row of (rows ?? []) as TrackRowShape[]) out.set(row.video_id, trackOf(row));
    }
    return out;
  }

  /** pull what changed in the cloud, merge it into the phone, queue what only the phone has */
  async reconcile(): Promise<void> {
    const uid = this.state.userId;
    if (!uid) return;
    // the first sign-in uploads the plays that exist now; plays pulled below must not be part of that
    if (!this.state.playsBulk) this.state.playsBulk = { max: this.deps.local.maxPlayId(), cursor: 0, done: false };
    await this.pullProfile(uid);
    await this.pullLikes(uid);
    await this.pullPlaylists(uid);
    await this.pullPlays(uid);
    this.save();
    await this.uploadExistingPlays(uid);
    this.save();
  }

  private async pullProfile(uid: string) {
    const remote = (await must(
      this.deps.client.from("profiles").select("handle,display_name,avatar_url,updated_at").eq("id", uid).maybeSingle(),
    )) as { handle: string; display_name: string | null; avatar_url: string | null; updated_at: string } | null;
    if (!remote) return;
    const s = this.state;
    const local = this.deps.local.profile();
    const keys = this.pendingKeys();
    const at = this.now();
    const remoteAt = ms(remote.updated_at);

    if (!keys.has("profile")) {
      if (remote.display_name === null) {
        // a brand new cloud profile: what this phone shows becomes the cloud profile
        this.enqueue({ kind: "profile", at });
        s.profileSeenAt = remoteAt;
      } else if (remoteAt > s.profileSeenAt) {
        s.profileSeenAt = remoteAt;
        if (remoteAt > s.profileEditedAt) {
          this.deps.local.applyProfile({ displayName: remote.display_name, handle: remote.handle });
        } else {
          this.enqueue({ kind: "profile", at: s.profileEditedAt });
        }
      } else if (s.profileEditedAt > remoteAt) {
        this.enqueue({ kind: "profile", at: s.profileEditedAt });
      }
    }

    if (!this.pendingKeys().has("avatar")) {
      if (remote.avatar_url !== s.avatarRemote && remoteAt > s.profileEditedAt) {
        // changed on another device
        this.deps.local.applyProfile({ avatarUri: remote.avatar_url });
        s.avatarRemote = remote.avatar_url;
        s.avatarSent = remote.avatar_url;
      } else if (local.avatarUri && !isRemoteUrl(local.avatarUri) && local.avatarUri !== s.avatarSent) {
        this.enqueue({ kind: "avatar", at, uri: local.avatarUri });
      }
    }
  }

  private async pullLikes(uid: string) {
    const s = this.state;
    const keys = this.pendingKeys();
    const rows = await this.fetchAll<{ video_id: string; created_at: string; deleted_at: string | null; synced_at: string }>((from, to) => {
      let query = this.deps.client.from("likes").select("video_id,created_at,deleted_at,synced_at").eq("user_id", uid);
      if (s.cursors.likes) query = query.gte("synced_at", s.cursors.likes);
      return query.order("synced_at", { ascending: true }).order("video_id", { ascending: true }).range(from, to);
    });
    const deferred = s.deferred.likes.filter((id) => !rows.some((row) => row.video_id === id));
    if (deferred.length) {
      for (let i = 0; i < deferred.length; i += CHUNK) {
        const extra = await must(
          this.deps.client.from("likes").select("video_id,created_at,deleted_at,synced_at").eq("user_id", uid).in("video_id", deferred.slice(i, i + CHUNK)),
        );
        rows.push(...((extra ?? []) as typeof rows));
      }
    }
    const deferredNext: string[] = [];

    const local = this.deps.local.likes();
    const have = new Set(local.map((track) => track.id));
    const base = new Set(s.likesBase);
    const add: { id: string; at: number }[] = [];
    const remove: string[] = [];
    for (const row of rows) {
      const id = row.video_id;
      if (keys.has(`like:${id}`)) {
        deferredNext.push(id);
        continue;
      }
      if (!row.deleted_at) {
        base.add(id);
        if (!have.has(id)) add.push({ id, at: ms(row.created_at) });
      } else if (have.has(id) && base.has(id)) {
        // liked here and in sync before, unliked on another device since
        remove.push(id);
        base.delete(id);
      } else if (!have.has(id)) {
        base.delete(id);
      }
      // else: liked here, never synced, tombstone in the cloud: keep it (queued below)
    }
    const likesCursor = rows.reduce((max, row) => (row.synced_at > max ? row.synced_at : max), s.cursors.likes ?? "");

    let added: Track[] = [];
    if (add.length) {
      const tracks = await this.fetchTracks(add.map((a) => a.id));
      added = add
        .sort((a, b) => b.at - a.at)
        .map((a) => tracks.get(a.id))
        .filter((track): track is Track => Boolean(track));
    }
    if (added.length || remove.length) {
      this.deps.local.applyLikes({ add: added, remove });
      for (const track of added) base.add(track.id);
    }
    // only now that everything is applied: a failure above makes the next pull redo it
    if (rows.length) s.cursors.likes = likesCursor;
    s.deferred.likes = deferredNext;
    s.likesBase = [...base];

    // likes that exist only on this phone go up. newest first in the list = newest `at`, so the order survives
    const queued = this.pendingKeys();
    const startedAt = this.now();
    const after = this.deps.local.likes();
    after.forEach((track, index) => {
      if (base.has(track.id) || queued.has(`like:${track.id}`)) return;
      this.enqueue({ kind: "like", at: startedAt - index, track });
    });
  }

  private async pullPlaylists(uid: string) {
    const s = this.state;
    const keys = this.pendingKeys();
    type Row = {
      id: string;
      title: string;
      description: string | null;
      source: string | null;
      pinned: boolean;
      created_at: string;
      updated_at: string;
      deleted_at: string | null;
      synced_at: string;
    };
    const rows = await this.fetchAll<Row>((from, to) => {
      let query = this.deps.client.from("playlists").select("*").eq("owner_id", uid);
      if (s.cursors.playlists) query = query.gte("synced_at", s.cursors.playlists);
      return query.order("synced_at", { ascending: true }).order("id", { ascending: true }).range(from, to);
    });
    const deferred = s.deferred.playlists.filter((id) => !rows.some((row) => row.id === id));
    for (let i = 0; i < deferred.length; i += CHUNK) {
      const extra = await must(this.deps.client.from("playlists").select("*").eq("owner_id", uid).in("id", deferred.slice(i, i + CHUNK)));
      rows.push(...((extra ?? []) as Row[]));
    }
    const deferredNext: string[] = [];
    const baseNext = { ...s.playlistsBase };

    const local = this.deps.local.playlists();
    const byCloudId = new Map(local.map((playlist) => [playlistCloudId(playlist.id), playlist]));
    const take: Row[] = [];
    const drop: string[] = [];
    for (const row of rows) {
      const mine = byCloudId.get(row.id);
      if (keys.has(`playlist:${row.id}`)) {
        deferredNext.push(row.id);
        continue;
      }
      const remoteAt = ms(row.updated_at);
      if (row.deleted_at) {
        if (mine && remoteAt >= mine.updatedAt) drop.push(mine.id);
        else if (mine) this.enqueue({ kind: "playlist", at: mine.updatedAt, id: mine.id });
        delete baseNext[row.id];
      } else if (!mine) {
        take.push(row);
      } else if (remoteAt > mine.updatedAt) {
        take.push(row);
      } else if (remoteAt < mine.updatedAt) {
        this.enqueue({ kind: "playlist", at: mine.updatedAt, id: mine.id });
      } else {
        baseNext[row.id] = mine.updatedAt;
      }
    }
    const playlistsCursor = rows.reduce((max, row) => (row.synced_at > max ? row.synced_at : max), s.cursors.playlists ?? "");

    const upsert: SyncPlaylist[] = [];
    if (take.length) {
      const items: { playlist_id: string; position: number; video_id: string }[] = [];
      for (let i = 0; i < take.length; i += 50) {
        const ids = take.slice(i, i + 50).map((row) => row.id);
        items.push(
          ...(await this.fetchAll<(typeof items)[number]>((from, to) =>
            this.deps.client.from("playlist_tracks").select("playlist_id,position,video_id").in("playlist_id", ids).order("playlist_id").order("position").range(from, to),
          )),
        );
      }
      const tracks = await this.fetchTracks(items.map((item) => item.video_id));
      for (const row of take) {
        const mine = byCloudId.get(row.id);
        upsert.push({
          id: mine?.id ?? row.id,
          name: row.title,
          ...(row.description ? { description: row.description } : null),
          tracks: items
            .filter((item) => item.playlist_id === row.id)
            .sort((a, b) => a.position - b.position)
            .map((item) => tracks.get(item.video_id))
            .filter((track): track is Track => Boolean(track)),
          createdAt: ms(row.created_at),
          updatedAt: ms(row.updated_at),
          ...(row.source ? { source: row.source as SyncPlaylist["source"] } : null),
          ...(row.pinned ? { pinned: true } : null),
        });
        baseNext[row.id] = ms(row.updated_at);
      }
    }
    if (upsert.length || drop.length) this.deps.local.applyPlaylists({ upsert, remove: drop });
    if (rows.length) s.cursors.playlists = playlistsCursor;
    s.deferred.playlists = deferredNext;
    s.playlistsBase = baseNext;

    // playlists that exist only on this phone go up
    const queued = this.pendingKeys();
    for (const playlist of this.deps.local.playlists()) {
      const id = playlistCloudId(playlist.id);
      if (s.playlistsBase[id] === undefined && !queued.has(`playlist:${id}`)) this.enqueue({ kind: "playlist", at: playlist.updatedAt, id: playlist.id });
    }
  }

  private async pullPlays(uid: string) {
    const s = this.state;
    type Row = { id: number; client_id: string; video_id: string; started_at: string; listened_ms: number; skipped: boolean };
    const rows: Row[] = [];
    let cursor = s.cursors.plays;
    for (let page = 0; page < MAX_PULL_PAGES; page++) {
      const data = (await must(
        this.deps.client.from("plays").select("id,client_id,video_id,started_at,listened_ms,skipped").eq("user_id", uid).gt("id", cursor).order("id", { ascending: true }).range(0, PAGE - 1),
      )) as Row[] | null;
      if (!data?.length) break;
      rows.push(...data);
      cursor = data[data.length - 1]!.id;
      if (data.length < PAGE) break;
    }
    if (!rows.length) return;
    const known = new Set(this.deps.local.playKeys().map((key) => playClientId(key.trackId, key.startedAt)));
    const fresh = rows.filter((row) => !known.has(row.client_id));
    if (!fresh.length) {
      s.cursors.plays = cursor;
      return;
    }
    const tracks = await this.fetchTracks(fresh.map((row) => row.video_id));
    const out: PlayRow[] = [];
    for (const row of fresh) {
      const track = tracks.get(row.video_id);
      if (!track) continue;
      out.push({
        trackId: row.video_id,
        title: track.title,
        artist: track.artists[0]?.name ?? "",
        artistId: track.artists[0]?.id ?? null,
        artwork: track.artwork,
        durationMs: track.durationMs,
        startedAt: ms(row.started_at),
        listenedMs: row.listened_ms,
        skipped: row.skipped ? 1 : 0,
      });
    }
    if (out.length) this.deps.local.addPlays(out);
    s.cursors.plays = cursor;
  }

  /** first sign-in: plays that were logged before the account existed go up in resumable pages */
  private async uploadExistingPlays(uid: string) {
    const bulk = this.state.playsBulk;
    if (!bulk || bulk.done) return;
    for (;;) {
      const page = this.deps.local.playsPage(bulk.cursor, bulk.max, PLAY_CHUNK);
      if (!page.length) break;
      await this.sendPlays(uid, page);
      bulk.cursor = page[page.length - 1]!.id;
      this.save();
      if (page.length < PLAY_CHUNK) break;
    }
    bulk.done = true;
  }

  // ---------- flush ----------

  /** send the outbox. a failure that can be retried stops here and backs off; one that never can is dropped. */
  async flush(): Promise<void> {
    const uid = this.state.userId;
    if (!uid || !this.state.outbox.length) return;
    const batch = [...this.state.outbox];

    // songs first: likes, playlists and plays all point at them
    const songs = new Map<string, Track>();
    for (const op of batch) {
      if (op.kind === "like" || op.kind === "unlike") songs.set(op.track.id, op.track);
      else if (op.kind === "play") songs.set(op.row.trackId, trackOfPlay(op.row));
    }
    await this.guarded(async () => {
      const rows = [...songs.values()].map(trackRow);
      for (let i = 0; i < rows.length; i += CHUNK) {
        await must(this.deps.client.from("tracks").upsert(rows.slice(i, i + CHUNK), { onConflict: "video_id", ignoreDuplicates: true }));
      }
    }, "tracks");

    const likes = batch.filter((op): op is Extract<Op, { kind: "like" | "unlike" }> => op.kind === "like" || op.kind === "unlike");
    await this.each(likes, async (group) => {
      await must(
        this.deps.client.from("likes").upsert(
          group.map((op) => ({
            user_id: uid,
            video_id: op.track.id,
            created_at: iso(op.at),
            updated_at: iso(op.at),
            deleted_at: op.kind === "unlike" ? iso(op.at) : null,
          })),
          { onConflict: "user_id,video_id" },
        ),
      );
      const base = new Set(this.state.likesBase);
      for (const op of group) {
        if (op.kind === "like") base.add(op.track.id);
        else base.delete(op.track.id);
      }
      this.state.likesBase = [...base];
    }, CHUNK);

    for (const op of batch.filter((o): o is Extract<Op, { kind: "playlist" | "playlist.delete" }> => o.kind === "playlist" || o.kind === "playlist.delete")) {
      await this.each([op], async () => this.sendPlaylist(op), 1);
    }

    const plays = batch.filter((op): op is Extract<Op, { kind: "play" }> => op.kind === "play");
    await this.each(plays, async (group) => this.sendPlays(uid, group.map((op) => op.row)), PLAY_CHUNK);

    for (const op of batch.filter((o): o is Extract<Op, { kind: "profile" }> => o.kind === "profile")) {
      await this.each([op], async () => this.sendProfile(uid), 1);
    }
    for (const op of batch.filter((o): o is Extract<Op, { kind: "avatar" }> => o.kind === "avatar")) {
      await this.each([op], async () => this.sendAvatar(uid, op), 1);
    }
  }

  /** run one stage: a retryable error propagates (the pass backs off), a permanent one is logged and skipped */
  private async guarded(run: () => Promise<void>, what: string) {
    try {
      await run();
    } catch (error) {
      if (error instanceof SyncError && !error.retry) {
        this.log(`${what}: permanent error`, error.message);
        this.state.lastError = error.message;
        return;
      }
      throw error;
    }
  }

  /** send ops in groups; if a group fails for good, retry its ops one by one so one bad op cannot block the rest */
  private async each<T extends Op>(ops: T[], send: (group: T[]) => Promise<void>, size: number) {
    for (let i = 0; i < ops.length; i += size) {
      const group = ops.slice(i, i + size);
      try {
        await send(group);
        this.ack(group);
      } catch (error) {
        if (!(error instanceof SyncError) || error.retry) throw error;
        if (group.length === 1) {
          this.log(`dropped ${group[0]!.kind}`, error.message);
          this.state.lastError = error.message;
          this.ack(group);
          continue;
        }
        for (const op of group) {
          try {
            await send([op]);
          } catch (single) {
            if (!(single instanceof SyncError) || single.retry) throw single;
            this.log(`dropped ${op.kind}`, single.message);
            this.state.lastError = single.message;
          }
          this.ack([op]);
        }
      }
    }
  }

  private async sendPlays(uid: string, rows: PlayRow[]) {
    const songs = new Map(rows.map((row) => [row.trackId, trackRow(trackOfPlay(row))]));
    const list = [...songs.values()];
    for (let i = 0; i < list.length; i += CHUNK) {
      await must(this.deps.client.from("tracks").upsert(list.slice(i, i + CHUNK), { onConflict: "video_id", ignoreDuplicates: true }));
    }
    await must(
      this.deps.client.from("plays").upsert(
        rows.map((row) => ({
          user_id: uid,
          client_id: playClientId(row.trackId, row.startedAt),
          video_id: row.trackId,
          started_at: iso(row.startedAt),
          listened_ms: Math.max(0, Math.round(row.listenedMs)),
          skipped: Boolean(row.skipped),
        })),
        { onConflict: "user_id,client_id", ignoreDuplicates: true },
      ),
    );
  }

  private async sendPlaylist(op: Extract<Op, { kind: "playlist" | "playlist.delete" }>) {
    const id = playlistCloudId(op.id);
    if (op.kind === "playlist.delete") {
      const applied = await must(
        this.deps.client.rpc("sync_playlist", {
          p_playlist: { id, title: op.name || "-", updated_at: iso(op.at), deleted_at: iso(op.at) },
          p_tracks: [],
        }),
      );
      if (applied === false) this.state.deferred.playlists.push(id);
      else delete this.state.playlistsBase[id];
      return;
    }
    const playlist = this.deps.local.playlists().find((item) => item.id === op.id);
    if (!playlist) return; // deleted since: its delete op replaced this one, nothing to send
    const applied = await must(
      this.deps.client.rpc("sync_playlist", {
        p_playlist: {
          id,
          title: playlist.name,
          description: playlist.description ?? null,
          cover_url: playlist.tracks[0]?.artwork || null,
          source: playlist.source ?? null,
          pinned: Boolean(playlist.pinned),
          created_at: iso(playlist.createdAt),
          updated_at: iso(playlist.updatedAt),
          deleted_at: null,
        },
        p_tracks: playlist.tracks.map((track) => ({ ...trackRow(track), added_at: iso(playlist.updatedAt) })),
      }),
    );
    if (applied === false) this.state.deferred.playlists.push(id);
    else this.state.playlistsBase[id] = playlist.updatedAt;
  }

  private async sendProfile(uid: string) {
    const profile = this.deps.local.profile();
    const patch: Record<string, string> = {};
    if (profile.displayName.trim()) patch.display_name = profile.displayName.trim().slice(0, 40);
    if (HANDLE_RE.test(profile.handle)) patch.handle = profile.handle;
    if (!Object.keys(patch).length) return;
    try {
      await must(this.deps.client.from("profiles").update(patch).eq("id", uid));
      if (patch.handle) this.state.handleRejected = null;
    } catch (error) {
      if (error instanceof SyncError && error.code === "23505") {
        // the handle is taken: the cloud keeps its own, and the phone follows
        const remote = (await must(this.deps.client.from("profiles").select("handle").eq("id", uid).maybeSingle())) as { handle: string } | null;
        if (remote) this.deps.local.applyProfile({ handle: remote.handle });
        if (patch.display_name) await must(this.deps.client.from("profiles").update({ display_name: patch.display_name }).eq("id", uid));
        this.state.lastError = "handle_taken";
        this.state.handleRejected = patch.handle ?? null;
        return;
      }
      throw error;
    }
  }

  private async sendAvatar(uid: string, op: Extract<Op, { kind: "avatar" }>) {
    if (!op.uri) {
      await must(this.deps.client.from("profiles").update({ avatar_url: null }).eq("id", uid));
      this.state.avatarRemote = null;
      this.state.avatarSent = null;
      return;
    }
    if (isRemoteUrl(op.uri)) return;
    if (!this.deps.readFile) throw new SyncError("no way to read the photo", false);
    let bytes: ArrayBuffer | Uint8Array;
    try {
      bytes = await this.deps.readFile(op.uri);
    } catch {
      throw new SyncError("photo unreadable", false);
    }
    const path = `${uid}/avatar.jpg`;
    const storage = this.deps.client.storage.from("avatars");
    const uploaded = await storage.upload(path, bytes as ArrayBuffer, { contentType: "image/jpeg", upsert: true });
    if (uploaded.error) throw classify(uploaded.error as { message?: string; statusCode?: string });
    const url = `${storage.getPublicUrl(path).data.publicUrl}?v=${op.at}`;
    await must(this.deps.client.from("profiles").update({ avatar_url: url }).eq("id", uid));
    this.state.avatarRemote = url;
    this.state.avatarSent = op.uri;
  }
}

export { isUuid, toUuid };
