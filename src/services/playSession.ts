// listening-session tracker: pure logic (no react-native, no storage) so it can be simulated.
// fed with the engine's position updates; decides when a play is worth a row in the log.
import type { Track } from "./types";

export interface PlayRow {
  trackId: string;
  title: string;
  artist: string;
  artistId: string | null;
  artwork: string;
  durationMs: number;
  /** epoch ms */
  startedAt: number;
  listenedMs: number;
  skipped: 0 | 1;
}

export interface PlaySink {
  write(row: PlayRow): void;
  /** the partial session while the app is in the background (null = nothing pending) */
  pending(row: PlayRow | null): void;
}

/** a delta bigger than this is a seek or a jump, not listening */
export const MAX_STEP_S = 2.5;
export const MIN_KEEP_MS = 30_000;
/** songs shorter than this count after 45 % of their length instead of 30 s */
export const SHORT_TRACK_MS = 65_000;
export const SHORT_TRACK_SHARE = 0.45;
const PENDING_EVERY_MS = 10_000;

/** same rule as player.ts: heard 60 % (at most 2.5 min) = a full listen, leaving earlier = a skip */
export const neededSeconds = (lengthS: number) => Math.min(150, lengthS * 0.6);

/** real active listening that counts as a play: 30 s, or 45 % for songs under 65 s */
export function qualifies(listenedMs: number, durationMs: number): boolean {
  if (durationMs > 0 && durationMs < SHORT_TRACK_MS) return listenedMs >= durationMs * SHORT_TRACK_SHARE;
  return listenedMs >= MIN_KEEP_MS;
}

/** does a finished session earn a row? (shared by live tracking and crash recovery) */
export function worthWriting(row: PlayRow): boolean {
  return qualifies(row.listenedMs, row.durationMs);
}

interface Session {
  key: string;
  track: Track;
  startedAt: number;
  listenedMs: number;
  lastPos: number;
  lastSaved: number;
  /** the play threshold was crossed (onQualified has fired) */
  qualified: boolean;
}

export class PlaySessionTracker {
  private s: Session | null = null;
  private background = false;

  constructor(
    private sink: PlaySink,
    private now: () => number = Date.now,
    /** fires once per session, the moment real listening crosses the play threshold */
    private onQualified?: (track: Track) => void,
  ) {}

  private open(track: Track, key: string, position: number): Session {
    const at = this.now();
    return (this.s = { key, track, startedAt: at, listenedMs: 0, lastPos: position, lastSaved: at, qualified: false });
  }

  private row(s: Session): PlayRow {
    const lengthS = s.track.durationMs / 1000;
    const first = s.track.artists[0];
    return {
      trackId: s.track.id,
      title: s.track.title,
      artist: first?.name ?? "",
      artistId: first?.id ?? null,
      artwork: s.track.artwork,
      durationMs: s.track.durationMs,
      startedAt: s.startedAt,
      // a crossfade overlap can feed a few seconds of the next deck: never above the song's length
      listenedMs: Math.round(Math.min(s.listenedMs, s.track.durationMs + 1000)),
      skipped: s.lastPos < neededSeconds(lengthS) ? 1 : 0,
    };
  }

  /** the current song changed (queue index moved, crossfade done, new queue): close the old session */
  sync(key: string | null) {
    if (this.s && this.s.key !== key) this.end();
  }

  end() {
    const s = this.s;
    if (!s) return;
    this.s = null;
    const row = this.row(s);
    this.sink.pending(null);
    if (worthWriting(row)) this.sink.write(row);
  }

  /**
   * one position update from the engine. only the position delta is counted (not scaled by
   * playback rate), only while playing, and only for 0 < delta <= 2.5 s.
   */
  state(track: Track, key: string, position: number, playing: boolean, repeatOne = false) {
    this.sync(key);
    const s = this.s;
    if (!s) {
      if (playing) this.open(track, key, position);
      return;
    }
    // repeat-one wraps the song back to its start: a new play
    if (repeatOne && s.lastPos >= track.durationMs / 1000 - 3 && position < 3 && position < s.lastPos) {
      this.end();
      if (playing) this.open(track, key, position);
      return;
    }
    const delta = position - s.lastPos;
    if (playing && delta > 0 && delta <= MAX_STEP_S) s.listenedMs += delta * 1000;
    s.lastPos = position;
    if (!s.qualified && qualifies(s.listenedMs, track.durationMs)) {
      s.qualified = true;
      try {
        this.onQualified?.(s.track);
      } catch {
        // recent/history is a bonus: never break playback over it
      }
    }
    if (this.background && this.now() - s.lastSaved >= PENDING_EVERY_MS) this.savePending(s);
  }

  private savePending(s: Session) {
    s.lastSaved = this.now();
    this.sink.pending(this.row(s));
  }

  /** app went to the background: persist the partial session, keep it open */
  toBackground() {
    this.background = true;
    if (this.s) this.savePending(this.s);
  }

  /** app is back: the session simply continues */
  toForeground() {
    this.background = false;
    this.sink.pending(null);
  }
}
