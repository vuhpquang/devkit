import { useEffect, useMemo, useState } from "react";
import { tools } from "../tools/registry";
import type { ToolDef } from "../tools/types";
import { favoritesUseAlt, onlyAlt, onlyMod } from "../lib/platform";
import { usePrefs } from "./prefs";
import { isToolVisible, useSettings } from "./settings";

/** ⌘1 … ⌘9 open the first nine favorites. */
export const FAVORITE_SHORTCUTS = 9;

/** Favorites in the user's order, without tools hidden in Settings. The sidebar, Home and ⌘1…⌘9 share it. */
export function useFavoriteTools(): ToolDef[] {
  const { favorites } = usePrefs();
  const { settings } = useSettings();
  return useMemo(() => {
    const visible = tools.filter((t) => isToolVisible(t, settings));
    return favorites.map((id) => visible.find((t) => t.id === id)).filter((t): t is ToolDef => !!t);
  }, [favorites, settings]);
}

type KeyLike = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "code">;

/**
 * The digit of a ⌘0…⌘9 press (by physical key, so it works on any layout), otherwise null.
 * ⌘0 = All tools, ⌘1…⌘9 = the favorite at that position. On the web, and in the Windows and Linux apps, ⌥0…⌥9:
 * browsers use ⌘1…⌘9 for their tabs, and Windows keeps its own key.
 */
export function numberShortcut(e: KeyLike, useAlt = favoritesUseAlt()): number | null {
  if (!(useAlt ? onlyAlt(e) : onlyMod(e, true))) return null;
  const m = /^Digit([0-9])$/.exec(e.code);
  return m ? Number(m[1]) : null;
}

/**
 * Ctrl+Tab / Ctrl+Shift+Tab, like browser tabs: the next / previous favorite, wrapping around.
 * From Home or a tool that isn't a favorite: the first / last favorite. No favorites → null.
 */
export function cycleFavorite(favoriteIds: string[], activeId: string | null, dir: 1 | -1): string | null {
  const n = favoriteIds.length;
  if (n === 0) return null;
  const at = activeId === null ? -1 : favoriteIds.indexOf(activeId);
  if (at < 0) return favoriteIds[dir === 1 ? 0 : n - 1];
  return favoriteIds[(at + dir + n) % n];
}

/** Ctrl+Tab = 1, Ctrl+Shift+Tab = -1, anything else null. */
export function tabCycleDirection(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">): 1 | -1 | null {
  if (e.key !== "Tab" || !e.ctrlKey || e.metaKey || e.altKey) return null;
  return e.shiftKey ? -1 : 1;
}

/** How long ⌘ must be held alone before the numbers show. 0 = at once: the owner wants them the moment ⌘ goes down (2026-11-23). */
export const CMD_HOLD_MS = 0;

/** True while ⌘ is held down (after `delay`). Another chord hides it, except ⌘0…⌘9. */
export function useCmdHeld(delay = CMD_HOLD_MS): boolean {
  const [held, setHeld] = useState(false);
  const useAlt = favoritesUseAlt();
  const key = useAlt ? "Alt" : "Meta";
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reset = () => {
      clearTimeout(timer);
      timer = undefined;
      setHeld(false);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.key === key) {
        if (e.ctrlKey || e.shiftKey || (useAlt ? e.metaKey : e.altKey)) return reset();
        if (delay <= 0) setHeld(true);
        else if (timer === undefined) timer = setTimeout(() => setHeld(true), delay);
      } else if (numberShortcut(e) === null) {
        reset();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === key) reset();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, [delay, key, useAlt]);
  return held;
}
