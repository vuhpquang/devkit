import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { inApp } from "./menuEvents";

/**
 * Usage analytics (Pulse). The queue, batching and sending live in Rust (`src-tauri/src/pulse.rs`): the
 * webview can't post to pulse.vuhpquang.com (its CORS only allows the owner's sites), and DevKit must keep
 * working offline. The page only syncs the Settings switch and reports which tool was opened — the tool id,
 * never what is typed or pasted into it.
 */

/** Opening the same tool again within this window counts once (switching back and forth, hand-offs). */
export const REOPEN_WINDOW_MS = 5000;

/** Pulse feature ids are snake_case: the registry id with `-` → `_` (`json-format` → `json_format`). */
export function featureId(toolId: string): string {
  return toolId.replace(/-/g, "_");
}

/** Pure debounce: true when `toolId` wasn't counted in the last `windowMs`. */
export function createOpenTracker(windowMs = REOPEN_WINDOW_MS) {
  const last = new Map<string, number>();
  return (toolId: string, now: number): boolean => {
    const prev = last.get(toolId);
    if (prev !== undefined && now - prev < windowMs) return false;
    last.set(toolId, now);
    return true;
  };
}

/** Tells Rust whether sharing is on (off deletes the queue) and the build number. No-op in a browser. */
export function usePulseSettings(enabled: boolean, build: string) {
  useEffect(() => {
    if (!inApp()) return;
    invoke("pulse_configure", { enabled, build }).catch(() => {});
  }, [enabled, build]);
}

/** `feature_opened` each time a tool opens (repeats within a few seconds count once). */
export function useToolOpenedEvent(toolId: string | null, enabled: boolean) {
  const shouldTrack = useRef(createOpenTracker());
  useEffect(() => {
    if (!toolId || !enabled || !inApp()) return;
    if (!shouldTrack.current(toolId, Date.now())) return;
    invoke("pulse_feature_opened", { feature: featureId(toolId) }).catch(() => {});
  }, [toolId, enabled]);
}
