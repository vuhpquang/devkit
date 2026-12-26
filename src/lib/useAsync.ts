import { useEffect, useRef, useState, type DependencyList } from "react";

export interface AsyncState<T> {
  value: T | null;
  error: string | null;
  busy: boolean;
}

/**
 * Runs `work` (after `delay` ms of quiet) whenever `deps` change and keeps the last value meanwhile, so previews don't
 * blink while typing. `work` returning null means there is nothing to do. Late answers are dropped.
 */
export function useAsync<T>(work: () => Promise<T> | null, deps: DependencyList, delay = 200): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ value: null, error: null, busy: false });
  const run = useRef(0);
  useEffect(() => {
    const id = ++run.current;
    const t = setTimeout(() => {
      const p = work();
      if (!p) return setState({ value: null, error: null, busy: false });
      setState((s) => ({ ...s, busy: true }));
      p.then(
        (value) => id === run.current && setState({ value, error: null, busy: false }),
        (e: unknown) => id === run.current && setState((s) => ({ value: s.value, error: (e as Error).message ?? String(e), busy: false })),
      );
    }, delay);
    return () => {
      clearTimeout(t);
      run.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
