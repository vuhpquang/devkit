import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { readSaved, savedKey, useRememberInput, writeSaved } from "./saved";
import { ToolIdContext } from "./toolActive";

/**
 * Documents too big for localStorage (its 5 MB are shared by every tool): Scratchpad's tabs, Excalidraw's drawing. Kept
 * in IndexedDB under the same `devkit.input.<tool>.<name>` keys and the same "Remember tool input" setting as `useSaved`.
 */
const DB = "devkit";
const STORE = "docs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => void r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const hasDb = () => typeof indexedDB !== "undefined";

export async function readDoc(key: string): Promise<unknown> {
  return hasDb() ? run("readonly", (s) => s.get(key)) : readSaved(key);
}
export async function writeDoc(key: string, value: unknown): Promise<void> {
  if (hasDb()) await run("readwrite", (s) => s.put(value, key));
  else writeSaved(key, value);
}
export async function clearDocs(): Promise<void> {
  if (hasDb()) await run("readwrite", (s) => s.clear()).catch(() => {});
}

export interface SavedDoc<T> {
  /** undefined while loading; null when nothing is stored. */
  initial: T | null | undefined;
  /** Stores a new version (read when it is written) shortly after the last change, and at once when the tool closes or DevKit goes away. */
  save: (value: () => T) => void;
  /** Set when the last write failed: the user must hear that their work isn't kept. */
  failed: boolean;
}

export function useSavedDoc<T>(name: string, delay = 300): SavedDoc<T> {
  const toolId = useContext(ToolIdContext);
  const remember = useRememberInput();
  const key = toolId && remember ? savedKey(toolId, name) : null;
  const [initial, setInitial] = useState<T | null | undefined>(key ? undefined : null);
  const [failed, setFailed] = useState(false);
  const pending = useRef<{ key: string; value: () => T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!key) return;
    let current = true;
    readDoc(key).then(
      (v) => current && setInitial((v as T) ?? null),
      () => current && setInitial(null),
    );
    return () => void (current = false);
    // Read once; later changes of the setting only decide whether to write.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = null;
    if (p) writeDoc(p.key, p.value()).then(() => setFailed(false), () => setFailed(true));
  }, []);

  const save = useCallback(
    (value: () => T) => {
      if (!key) return;
      pending.current = { key, value };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    [key, flush, delay],
  );

  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  return { initial, save, failed };
}
