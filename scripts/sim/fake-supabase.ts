// an in-memory stand-in for the parts of supabase-js the sync engine uses.
// it behaves like the migration: row ownership, foreign keys, last-write-wins on likes/playlists,
// server-side synced_at, unique handles, and `sync_playlist` as one atomic call.
// not a full postgrest: only the chain shapes src/backend/sync/engine.ts calls.

type Row = Record<string, any>;
type Result = { data: any; error: { message: string; code?: string } | null; status: number };

export class FakeServer {
  online = true;
  private last = 0;
  /** `time` is the simulation's shared clock: the server's now() */
  constructor(private time: { now: number }) {}
  get clock() {
    return this.time.now;
  }
  calls: string[] = [];
  tables: Record<string, Row[]> = { profiles: [], tracks: [], likes: [], playlists: [], playlist_tracks: [], plays: [] };
  files = new Map<string, unknown>();
  private playId = 0;

  /** a strictly increasing server stamp (two writes in the same millisecond still order) */
  tick() {
    this.last = Math.max(this.last + 1, this.time.now);
    return new Date(this.last).toISOString();
  }
  iso() {
    return new Date(this.clock).toISOString();
  }

  /** a signed-in user (a fresh account gets its profile from the "signup trigger") */
  signUp(uid: string, email: string) {
    const base = email.split("@")[0]!.toLowerCase().replace(/[^a-z0-9_.]/g, "");
    this.tables.profiles!.push({ id: uid, handle: base, display_name: null, avatar_url: null, bio: null, is_public: true, created_at: this.iso(), updated_at: this.iso() });
  }

  client(uid: string) {
    return new FakeClient(this, uid) as any;
  }
}

const down = (): Result => ({ data: null, error: { message: "TypeError: Failed to fetch", code: "" }, status: 0 });

class FakeClient {
  constructor(
    private srv: FakeServer,
    private uid: string,
  ) {}

  from(table: string) {
    return new Query(this.srv, this.uid, table);
  }

  async rpc(name: string, args: { p_playlist: Row; p_tracks: Row[] }): Promise<Result> {
    if (!this.srv.online) return down();
    this.srv.calls.push(`rpc:${name}`);
    const { p_playlist: p, p_tracks: tracks } = args;
    const t = this.srv.tables;
    for (const track of tracks) if (!t.tracks!.some((r) => r.video_id === track.video_id)) t.tracks!.push({ video_id: track.video_id, title: track.title, artists: track.artists, album: track.album, duration_ms: track.duration_ms, square_art: track.square_art, updated_at: this.srv.iso() });
    const existing = t.playlists!.find((r) => r.id === p.id);
    if (existing && existing.owner_id !== this.uid) return { data: null, error: { message: "new row violates row-level security policy", code: "42501" }, status: 403 };
    const updatedAt = new Date(Math.min(Date.parse(p.updated_at), this.srv.clock + 5 * 60_000)).toISOString();
    if (existing && updatedAt < existing.updated_at) return { data: false, error: null, status: 200 };
    const next = {
      id: p.id,
      owner_id: this.uid,
      title: p.title,
      description: p.description ?? null,
      cover_url: p.cover_url ?? null,
      source: p.source ?? null,
      is_public: existing?.is_public ?? false,
      pinned: Boolean(p.pinned),
      created_at: existing?.created_at ?? p.created_at ?? this.srv.iso(),
      updated_at: updatedAt,
      deleted_at: p.deleted_at ?? null,
      synced_at: this.srv.tick(),
    };
    if (existing) Object.assign(existing, next);
    else t.playlists!.push(next);
    t.playlist_tracks = t.playlist_tracks!.filter((r) => r.playlist_id !== p.id);
    if (!p.deleted_at) tracks.forEach((track, position) => t.playlist_tracks!.push({ playlist_id: p.id, position, video_id: track.video_id, added_at: track.added_at }));
    return { data: true, error: null, status: 200 };
  }

  storage = {
    from: (bucket: string) => ({
      upload: async (path: string, body: unknown) => {
        if (!this.srv.online) return { data: null, error: { message: "TypeError: Failed to fetch" } };
        if (!path.startsWith(`${this.uid}/`)) return { data: null, error: { message: "new row violates row-level security policy", statusCode: "403" } };
        this.srv.files.set(`${bucket}/${path}`, body);
        return { data: { path }, error: null };
      },
      getPublicUrl: (path: string) => ({ data: { publicUrl: `https://fake.supabase.co/storage/v1/object/public/${bucket}/${path}` } }),
    }),
  };
}

class Query {
  private op: "select" | "upsert" | "update" = "select";
  private filters: ((row: Row) => boolean)[] = [];
  private sorts: [string, boolean][] = [];
  private window: [number, number] | null = null;
  private payload: Row | Row[] = [];
  private opts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private single = false;

  constructor(
    private srv: FakeServer,
    private uid: string,
    private table: string,
  ) {}

  select() {
    return this;
  }
  eq(col: string, value: unknown) {
    this.filters.push((row) => row[col] === value);
    return this;
  }
  in(col: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[col]));
    return this;
  }
  gte(col: string, value: any) {
    this.filters.push((row) => row[col] >= value);
    return this;
  }
  gt(col: string, value: any) {
    this.filters.push((row) => row[col] > value);
    return this;
  }
  order(col: string, o: { ascending?: boolean } = {}) {
    this.sorts.push([col, o.ascending !== false]);
    return this;
  }
  range(a: number, b: number) {
    this.window = [a, b];
    return this;
  }
  maybeSingle() {
    this.single = true;
    return this;
  }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = "upsert";
    this.payload = rows;
    this.opts = opts;
    return this;
  }
  update(values: Row) {
    this.op = "update";
    this.payload = values;
    return this;
  }
  then<T>(resolve: (r: Result) => T, reject?: (e: unknown) => T) {
    return Promise.resolve(this.exec()).then(resolve, reject);
  }

  /** what this user may see (the migration's select policies) */
  private visible(row: Row) {
    const t = this.table;
    if (t === "likes" || t === "plays") return row.user_id === this.uid;
    if (t === "playlists") return row.owner_id === this.uid || (row.is_public && !row.deleted_at);
    if (t === "playlist_tracks") {
      const p = this.srv.tables.playlists!.find((r) => r.id === row.playlist_id);
      return Boolean(p && (p.owner_id === this.uid || (p.is_public && !p.deleted_at)));
    }
    if (t === "profiles") return row.id === this.uid || row.is_public;
    return true;
  }

  private exec(): Result {
    const srv = this.srv;
    if (!srv.online) return down();
    srv.calls.push(`${this.op}:${this.table}`);
    const rows = srv.tables[this.table]!;
    const denied = (message = "new row violates row-level security policy"): Result => ({ data: null, error: { message, code: "42501" }, status: 403 });

    if (this.op === "select") {
      let out = rows.filter((row) => this.visible(row) && this.filters.every((f) => f(row)));
      for (const [col, asc] of [...this.sorts].reverse()) out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
      if (this.window) out = out.slice(this.window[0], this.window[1] + 1);
      return { data: this.single ? (out[0] ?? null) : out.map((r) => ({ ...r })), error: null, status: 200 };
    }

    if (this.op === "update") {
      const targets = rows.filter((row) => this.visible(row) && this.filters.every((f) => f(row)));
      for (const row of targets) {
        if (this.table === "profiles") {
          if (row.id !== this.uid) return denied();
          const handle = (this.payload as Row).handle;
          if (handle && rows.some((r) => r !== row && r.handle.toLowerCase() === String(handle).toLowerCase())) {
            return { data: null, error: { message: 'duplicate key value violates unique constraint "profiles_handle_key"', code: "23505" }, status: 409 };
          }
          Object.assign(row, this.payload, { updated_at: srv.tick() });
        } else Object.assign(row, this.payload);
      }
      return { data: null, error: null, status: 204 };
    }

    // upsert
    const keys = (this.opts.onConflict ?? (this.table === "tracks" ? "video_id" : "id")).split(",");
    const list = Array.isArray(this.payload) ? this.payload : [this.payload];
    const lww = this.table === "likes" || this.table === "playlists";
    for (const incoming of list) {
      if ((this.table === "likes" || this.table === "plays") && incoming.user_id !== this.uid) return denied();
      if ((this.table === "likes" || this.table === "plays") && !srv.tables.tracks!.some((r) => r.video_id === incoming.video_id)) {
        return { data: null, error: { message: "insert or update violates foreign key constraint", code: "23503" }, status: 409 };
      }
      const found = rows.find((row) => keys.every((k) => row[k] === incoming[k]));
      if (found) {
        if (this.opts.ignoreDuplicates) continue;
        if (lww) {
          const at = new Date(Math.min(Date.parse(incoming.updated_at), srv.clock + 5 * 60_000)).toISOString();
          if (at < found.updated_at) continue;
          Object.assign(found, incoming, { updated_at: at, synced_at: srv.tick() });
        } else Object.assign(found, incoming, this.table === "tracks" ? { updated_at: srv.iso() } : {});
      } else {
        const row: Row = { ...incoming };
        if (lww) {
          row.updated_at = new Date(Math.min(Date.parse(incoming.updated_at), srv.clock + 5 * 60_000)).toISOString();
          row.synced_at = srv.tick();
        }
        if (this.table === "plays") row.id = (srv as any).playId = ((srv as any).playId ?? 0) + 1;
        if (this.table === "tracks") row.updated_at = srv.iso();
        rows.push(row);
      }
    }
    return { data: null, error: null, status: 201 };
  }
}
