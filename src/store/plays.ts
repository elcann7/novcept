// the listening log: one row per play worth remembering (see services/playSession.ts).
// phone: sqlite (expo-sqlite, also in expo go). web: a capped json list.
import { useMemo } from "react";
import { Platform } from "react-native";
import { create } from "zustand";
import { readJson, writeJson } from "./storage";
import { worthWriting, type PlayRow, type PlaySink } from "../services/playSession";

export type Range = "week" | "month" | "all";

export interface PlayEntry extends PlayRow {
  id: number;
}
export interface TopTrack {
  trackId: string;
  title: string;
  artist: string;
  artwork: string;
  plays: number;
  listenedMs: number;
}
export interface TopArtist {
  artist: string;
  artistId: string | null;
  artwork: string;
  plays: number;
  listenedMs: number;
}

const DAY = 86_400_000;
const WEB_KEY = "plays.log";
const PENDING_KEY = "plays.pending";
const WEB_CAP = 5000;
const SCHEMA_VERSION = 1;

const since = (range: Range) => (range === "week" ? Date.now() - 7 * DAY : range === "month" ? Date.now() - 30 * DAY : 0);

/** bumps when a play is written, so screens refresh */
export const usePlaysVersion = create<{ version: number }>(() => ({ version: 0 }));
const bump = () => usePlaysVersion.setState((s) => ({ version: s.version + 1 }));

// ---------- sqlite (phone) ----------
type Db = import("expo-sqlite").SQLiteDatabase;
let db: Db | null = null;

function database(): Db {
  if (db) return db;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { openDatabaseSync } = require("expo-sqlite") as typeof import("expo-sqlite");
  const opened = openDatabaseSync("echo-plays.db");
  const version = opened.getFirstSync<{ user_version: number }>("PRAGMA user_version")?.user_version ?? 0;
  if (version < 1) {
    opened.execSync(`
      CREATE TABLE IF NOT EXISTS plays (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        trackId TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        artistId TEXT,
        artwork TEXT NOT NULL,
        durationMs INTEGER NOT NULL,
        startedAt INTEGER NOT NULL,
        listenedMs INTEGER NOT NULL,
        skipped INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS plays_startedAt ON plays(startedAt);
      CREATE INDEX IF NOT EXISTS plays_trackId ON plays(trackId);
    `);
  }
  // later versions: add `if (version < 2) { ... }` blocks, then raise SCHEMA_VERSION
  if (version < SCHEMA_VERSION) opened.execSync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  db = opened;
  return opened;
}

// ---------- web fallback ----------
let webLog: PlayEntry[] | null = null;
const web = () => (webLog ??= readJson<PlayEntry[]>(WEB_KEY, []));

const isWeb = Platform.OS === "web";

function insertPlay(row: PlayRow) {
  if (isWeb) {
    const log = web();
    log.push({ ...row, id: (log[log.length - 1]?.id ?? 0) + 1 });
    if (log.length > WEB_CAP) log.splice(0, log.length - WEB_CAP);
    writeJson(WEB_KEY, log);
  } else {
    database().runSync(
      "INSERT INTO plays (trackId, title, artist, artistId, artwork, durationMs, startedAt, listenedMs, skipped) VALUES (?,?,?,?,?,?,?,?,?)",
      [row.trackId, row.title, row.artist, row.artistId, row.artwork, row.durationMs, row.startedAt, row.listenedMs, row.skipped],
    );
  }
}

/** who wants to know about new plays (the cloud sync): set by src/backend/sync/runtime.ts */
const playListeners = new Set<(row: PlayRow) => void>();
export function onPlayAdded(listener: (row: PlayRow) => void): () => void {
  playListeners.add(listener);
  return () => playListeners.delete(listener);
}

export function addPlay(row: PlayRow) {
  try {
    insertPlay(row);
    bump();
  } catch {
    // the log is a bonus: never break playback over it
    return;
  }
  for (const listener of playListeners) {
    try {
      listener(row);
    } catch {
      // a sync problem must never reach playback
    }
  }
}

// ---------- cloud sync access (src/backend/sync/local.ts) ----------

/** plays that came from the cloud: written without telling the listeners (they are not new) */
export function addPlaysQuietly(rows: PlayRow[]) {
  try {
    if (isWeb) {
      for (const row of rows) insertPlay(row);
    } else {
      const open = database();
      open.withTransactionSync(() => rows.forEach(insertPlay));
    }
    bump();
  } catch {
    // retried by the next sync
  }
}

export function playKeys(): { id: number; trackId: string; startedAt: number }[] {
  if (isWeb) return web().map((r) => ({ id: r.id, trackId: r.trackId, startedAt: r.startedAt }));
  return database().getAllSync<{ id: number; trackId: string; startedAt: number }>("SELECT id, trackId, startedAt FROM plays");
}

export function maxPlayId(): number {
  if (isWeb) return web().reduce((max, r) => Math.max(max, r.id), 0);
  return database().getFirstSync<{ m: number | null }>("SELECT MAX(id) AS m FROM plays")?.m ?? 0;
}

/** rows with afterId < id <= upToId, oldest first */
export function playsPage(afterId: number, upToId: number, limit: number): PlayEntry[] {
  if (isWeb) return web().filter((r) => r.id > afterId && r.id <= upToId).slice(0, limit);
  return database().getAllSync<PlayEntry>("SELECT * FROM plays WHERE id > ? AND id <= ? ORDER BY id LIMIT ?", [afterId, upToId, limit]);
}

/** "sign out and delete local data" */
export function clearPlays() {
  try {
    if (isWeb) {
      webLog = [];
      writeJson(WEB_KEY, []);
    } else {
      database().runSync("DELETE FROM plays");
    }
    bump();
  } catch {
    // nothing to clear
  }
}

/** a session left open when the app died (saved while in the background) */
export function recoverPending() {
  const row = readJson<PlayRow | null>(PENDING_KEY, null);
  if (!row) return;
  writeJson(PENDING_KEY, null);
  if (worthWriting(row)) addPlay(row);
}

export const playSink: PlaySink = {
  write: addPlay,
  pending: (row) => writeJson(PENDING_KEY, row),
};

// ---------- queries ----------
const sum = (rows: PlayEntry[], f: (r: PlayEntry) => number) => rows.reduce((a, r) => a + f(r), 0);
const inRange = (range: Range) => web().filter((r) => r.startedAt >= since(range));

export function totalListenedMs(range: Range): number {
  if (isWeb) return sum(inRange(range), (r) => r.listenedMs);
  return database().getFirstSync<{ t: number | null }>("SELECT SUM(listenedMs) AS t FROM plays WHERE startedAt >= ?", [since(range)])?.t ?? 0;
}

/** finished plays (skips are not counted) */
export function playCount(range: Range): number {
  if (isWeb) return inRange(range).filter((r) => !r.skipped).length;
  return database().getFirstSync<{ c: number }>("SELECT COUNT(*) AS c FROM plays WHERE startedAt >= ? AND skipped = 0", [since(range)])?.c ?? 0;
}

export function recentPlays(limit = 50): PlayEntry[] {
  if (isWeb) return web().slice(-limit).reverse();
  return database().getAllSync<PlayEntry>("SELECT * FROM plays ORDER BY startedAt DESC, id DESC LIMIT ?", [limit]);
}

export function topTracks(range: Range, limit = 10): TopTrack[] {
  if (isWeb) {
    const by = new Map<string, TopTrack & { at: number }>();
    for (const r of inRange(range)) {
      const t = by.get(r.trackId) ?? { trackId: r.trackId, title: r.title, artist: r.artist, artwork: r.artwork, plays: 0, listenedMs: 0, at: 0 };
      if (r.startedAt >= t.at) Object.assign(t, { title: r.title, artist: r.artist, artwork: r.artwork, at: r.startedAt });
      t.plays += r.skipped ? 0 : 1;
      t.listenedMs += r.listenedMs;
      by.set(r.trackId, t);
    }
    return [...by.values()]
      .filter((t) => t.plays > 0)
      .sort((a, b) => b.plays - a.plays || b.listenedMs - a.listenedMs)
      .slice(0, limit)
      .map(({ at: _at, ...t }) => t);
  }
  return database().getAllSync<TopTrack>(
    `SELECT trackId, title, artist, artwork, SUM(skipped = 0) AS plays, SUM(listenedMs) AS listenedMs, MAX(startedAt)
     FROM plays WHERE startedAt >= ? GROUP BY trackId HAVING plays > 0
     ORDER BY plays DESC, listenedMs DESC LIMIT ?`,
    [since(range), limit],
  );
}

export function topArtists(range: Range, limit = 10): TopArtist[] {
  if (isWeb) {
    const by = new Map<string, TopArtist>();
    for (const r of inRange(range).filter((x) => x.artist)) {
      const a = by.get(r.artist) ?? { artist: r.artist, artistId: r.artistId, artwork: r.artwork, plays: 0, listenedMs: 0 };
      a.plays += r.skipped ? 0 : 1;
      a.listenedMs += r.listenedMs;
      a.artistId ??= r.artistId;
      by.set(r.artist, a);
    }
    const tracks = topTracks(range, 1_000_000);
    return [...by.values()]
      .filter((a) => a.plays > 0)
      .sort((a, b) => b.plays - a.plays || b.listenedMs - a.listenedMs)
      .slice(0, limit)
      .map((a) => ({ ...a, artwork: tracks.find((t) => t.artist === a.artist)?.artwork ?? a.artwork }));
  }
  const from = since(range);
  return database().getAllSync<TopArtist>(
    `SELECT g.artist, g.artistId, g.plays, g.listenedMs,
       (SELECT p2.artwork FROM plays p2 WHERE p2.trackId =
          (SELECT p.trackId FROM plays p WHERE p.artist = g.artist AND p.startedAt >= ?
           GROUP BY p.trackId ORDER BY SUM(p.skipped = 0) DESC, SUM(p.listenedMs) DESC LIMIT 1)
        ORDER BY p2.startedAt DESC LIMIT 1) AS artwork
     FROM (SELECT artist, MAX(artistId) AS artistId, SUM(skipped = 0) AS plays, SUM(listenedMs) AS listenedMs
           FROM plays WHERE startedAt >= ? AND artist <> '' GROUP BY artist HAVING plays > 0
           ORDER BY plays DESC, listenedMs DESC LIMIT ?) g
     ORDER BY g.plays DESC, g.listenedMs DESC`,
    [from, from, limit],
  );
}

/** everything the stats / profile screens need for one range; refreshes when a play is written */
export function useListening(range: Range) {
  const version = usePlaysVersion((s) => s.version);
  return useMemo(() => {
    void version;
    try {
      return {
        totalMs: totalListenedMs(range),
        plays: playCount(range),
        tracks: topTracks(range, 10),
        artists: topArtists(range, 10),
        recent: recentPlays(50),
      };
    } catch {
      return { totalMs: 0, plays: 0, tracks: [] as TopTrack[], artists: [] as TopArtist[], recent: [] as PlayEntry[] };
    }
  }, [range, version]);
}
