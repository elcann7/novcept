// wires the sync engine to the app: store subscriptions turn local changes into ops,
// and timers / app state decide when to talk to the cloud. the app works the same without it.
import { AppState, Platform } from "react-native";
import { File } from "expo-file-system";
import { supabase } from "../supabase";
import { useLibrary } from "../../store/library";
import { usePlaylists } from "../../store/playlists";
import { onPlayAdded } from "../../store/plays";
import { useSettings } from "../../store/settings";
import { rawStore } from "../../store/storage";
import { diffLikes, diffPlaylists, diffProfile } from "./diff";
import { SyncEngine } from "./engine";
import { applying, localAdapter } from "./local";
import type { LocalProfile } from "./types";

const PUSH_DELAY = 1500;
const PULL_EVERY = 5 * 60_000;

let engine: SyncEngine | null = null;
let stops: (() => void)[] = [];
let pushTimer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pullTimer: ReturnType<typeof setInterval> | null = null;

async function readPhoto(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === "web") return (await fetch(uri)).arrayBuffer();
  return new File(uri).arrayBuffer();
}

function theEngine(): SyncEngine | null {
  if (!supabase) return null;
  return (engine ??= new SyncEngine({
    client: supabase,
    local: localAdapter,
    kv: rawStore,
    readFile: readPhoto,
  }));
}

export const syncEngine = () => engine;

/** after a pass: if it failed, try again when the backoff allows */
function afterPass(result: { ok: boolean; retryIn: number }) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  if (!result.ok && result.retryIn > 0) retryTimer = setTimeout(() => void syncNow(), result.retryIn + 50);
}

/** pull + merge + flush */
export async function syncNow(force = false) {
  const current = theEngine();
  if (!current?.active) return;
  afterPass(await current.sync(force));
}

/** flush only, shortly after a local change (changes in a burst go out together) */
function pushSoon() {
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    const current = engine;
    if (current?.active) void current.sync(false, true).then(afterPass);
  }, PUSH_DELAY);
}

export function startSync(userId: string) {
  const current = theEngine();
  if (!current) return;
  stopSync();
  current.activate(userId);

  const at = () => Date.now();
  const enqueue = (ops: Parameters<SyncEngine["enqueue"]>[0][]) => {
    if (!ops.length) return;
    ops.forEach((op) => current.enqueue(op));
    pushSoon();
  };

  stops.push(
    useLibrary.subscribe((state, prev) => {
      if (!applying.current && state.liked !== prev.liked) enqueue(diffLikes(prev.liked, state.liked, at()));
    }),
    usePlaylists.subscribe((state, prev) => {
      if (!applying.current && state.playlists !== prev.playlists) enqueue(diffPlaylists(prev.playlists, state.playlists, at()));
    }),
    useSettings.subscribe((state, prev) => {
      if (applying.current) return;
      const pick = (s: typeof state): LocalProfile => ({ displayName: s.displayName, handle: s.handle, avatarUri: s.avatarUri });
      enqueue(diffProfile(pick(prev), pick(state), at()));
    }),
    onPlayAdded((row) => enqueue([{ kind: "play", at: row.startedAt, row }])),
  );
  const appState = AppState.addEventListener("change", (status) => {
    if (status === "active") {
      supabase?.auth.startAutoRefresh();
      void syncNow();
    } else supabase?.auth.stopAutoRefresh();
  });
  stops.push(() => appState.remove());
  pullTimer = setInterval(() => void syncNow(), PULL_EVERY);

  void syncNow(true);
}

export function stopSync() {
  stops.forEach((stop) => stop());
  stops = [];
  for (const timer of [pushTimer, retryTimer]) if (timer) clearTimeout(timer);
  pushTimer = retryTimer = null;
  if (pullTimer) clearInterval(pullTimer);
  pullTimer = null;
}

/** sign-out: send what is queued (best effort, a few seconds), then forget the sync bookkeeping */
export async function endSync() {
  const current = engine;
  stopSync();
  if (!current?.active) return;
  await Promise.race([current.sync(true, true), new Promise((resolve) => setTimeout(resolve, 4000))]).catch(() => {});
  current.deactivate();
}
