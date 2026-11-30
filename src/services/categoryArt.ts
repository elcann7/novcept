// the search tiles are neutral; their only color is a small cover of the genre.
// the cover is the first playlist (else first song) of the category's search, looked
// up once (3 at a time, only for tiles on screen) and remembered for a week.
import { useEffect, useState } from "react";
import { readJson, writeJson } from "../store/storage";
import type { Category } from "../ui/categories";
import { search } from "./youtube";

const KEY = (id: string) => `catart.v1.${id}`;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const CONCURRENCY = 3;

const pending: Category[] = [];
const listeners = new Map<string, Set<(uri: string) => void>>();
const queued = new Set<string>();
let running = 0;

async function resolve(category: Category) {
  try {
    const found = await search(category.query);
    const uri = found.playlists.find((p) => p.artwork)?.artwork ?? found.songs.find((s) => s.artwork)?.artwork ?? "";
    writeJson(KEY(category.id), { uri, at: Date.now() });
    listeners.get(category.id)?.forEach((fn) => fn(uri));
  } catch {
    // offline: the tile stays plain, tried again next time it is on screen
  }
}

function pump() {
  while (running < CONCURRENCY && pending.length) {
    const category = pending.shift()!;
    running++;
    void resolve(category).finally(() => {
      running--;
      queued.delete(category.id);
      pump();
    });
  }
}

/** the cover for a category tile, or "" while unknown / when none exists */
export function useCategoryArt(category: Category): string {
  const saved = readJson<{ uri: string; at: number } | null>(KEY(category.id), null);
  const [uri, setUri] = useState(saved?.uri ?? "");
  useEffect(() => {
    const set = listeners.get(category.id) ?? new Set();
    set.add(setUri);
    listeners.set(category.id, set);
    const fresh = saved && Date.now() - saved.at < WEEK;
    if (!fresh && !queued.has(category.id)) {
      queued.add(category.id);
      pending.push(category);
      pump();
    }
    return () => void set.delete(setUri);
  }, [category.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return uri;
}
