import { useCallback, useEffect, useRef, useState } from "react";

export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const run = useRef(0);
  const reload = useCallback(() => {
    const id = ++run.current;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    load().then(
      (data) => id === run.current && setState({ data, error: null, loading: false }),
      (error) =>
        id === run.current &&
        setState({ data: null, error: error instanceof Error ? error.message : String(error), loading: false }),
    );
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(reload, [reload]);
  return { ...state, reload };
}
