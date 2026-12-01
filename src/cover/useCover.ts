import { useEffect, useState } from "react";
import { cachedCells, saveCells, type Cells, type GridSpec } from "./core";
import { sampleCells } from "./sample";

const CONCURRENCY = 2;
const pending: (() => Promise<void>)[] = [];
let running = 0;
const failed = new Set<string>();
const inFlight = new Map<string, Promise<Cells | null>>();

function pump() {
  while (running < CONCURRENCY && pending.length) {
    const job = pending.shift()!;
    running++;
    void job().finally(() => {
      running--;
      pump();
    });
  }
}

function compute(id: string, sources: string[], spec: GridSpec): Promise<Cells | null> {
  const flight = `${id}|${sources.join("|")}`;
  const existing = inFlight.get(flight);
  if (existing) return existing;
  const promise = new Promise<Cells | null>((resolve) => {
    pending.push(async () => {
      const hex = await sampleCells(sources, spec);
      if (!hex) failed.add(flight);
      resolve(hex ? saveCells(id, sources, spec, hex) : null);
    });
    pump();
  }).finally(() => inFlight.delete(flight));
  inFlight.set(flight, promise);
  return promise;
}

/**
 * the sampled cells of a picture: from memory / kv at once, else computed in the
 * background (2 at a time) and saved. null while computing, and for good if a
 * picture cannot be read (the caller then shows the plain cover).
 */
export function useCoverCells(id: string, sources: string[], spec: GridSpec): Cells | null {
  const signature = sources.join("|");
  const [cells, setCells] = useState<Cells | null>(() => (sources.length ? cachedCells(id, sources, spec) : null));
  useEffect(() => {
    if (!sources.length) return setCells(null);
    const cached = cachedCells(id, sources, spec);
    if (cached) return setCells(cached);
    setCells(null);
    if (failed.has(`${id}|${signature}`)) return;
    let alive = true;
    void compute(id, sources, spec).then((result) => alive && result && setCells(result));
    return () => {
      alive = false;
    };
  }, [id, signature, spec.cols, spec.rows]); // eslint-disable-line react-hooks/exhaustive-deps
  return cells;
}
