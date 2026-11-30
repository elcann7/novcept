import { useCallback, useEffect, useRef, useState } from "react";
import { readJson, writeJson } from "../store/storage";

/**
 * remote data that is shown at once from the last run (kv storage) and refreshed in
 * the background when it is older than maxAgeMs. empty answers never replace data.
 */
export function useCached<T extends unknown[]>(key: string, load: () => Promise<T>, maxAgeMs: number) {
  const [state, setState] = useState(() => {
    const saved = readJson<{ data: T; at: number } | null>(key, null);
    return { data: saved?.data ?? null, loading: false, failed: false };
  });
  const at = useRef(readJson<{ at: number } | null>(key, null)?.at ?? 0);
  const busy = useRef(false);

  const refresh = useCallback(
    async (force = false) => {
      if (busy.current || (!force && Date.now() - at.current < maxAgeMs)) return;
      busy.current = true;
      setState((prev) => ({ ...prev, loading: true, failed: false }));
      try {
        const data = await load();
        if (data.length) {
          at.current = Date.now();
          writeJson(key, { data, at: at.current });
          setState({ data, loading: false, failed: false });
        } else setState((prev) => ({ ...prev, loading: false, failed: !prev.data }));
      } catch {
        setState((prev) => ({ ...prev, loading: false, failed: !prev.data }));
      } finally {
        busy.current = false;
      }
    },
    [key], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh };
}
