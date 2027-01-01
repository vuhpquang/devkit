import { FAVORITE_MOD, isApple, isWeb, onlyMod } from "../lib/platform";

/** Every keyboard shortcut DevKit has, for the ⌘/ sheet. Keep it in step with the handlers in App.tsx and Sidebar. */
export interface ShortcutGroup {
  title: string;
  /** `keys`: one or more key combos; `range` joins two of them with "–" (⌘1–⌘9) instead of "/". */
  items: { keys: string[][]; label: string; range?: boolean }[];
}

const ALL_GROUPS: ShortcutGroup[] = [
  {
    title: "Navigate",
    items: [
      { keys: [["⌘", "K"]], label: "Find a tool" },
      { keys: [[FAVORITE_MOD, "0"]], label: "All tools" },
      { keys: [[FAVORITE_MOD, "1"], [FAVORITE_MOD, "9"]], label: "Open favorite 1 to 9", range: true },
      { keys: [["⌃", "Tab"], ["⌃", "⇧", "Tab"]], label: "Cycle favorites" },
      { keys: [["⌘", "["], ["⌘", "]"]], label: "Back / forward" },
      { keys: isApple() ? [["⌘", "E"], ["⌃", "⌘", "S"]] : [["⌘", "E"]], label: "Toggle sidebar" },
    ],
  },
  {
    title: "Favorites",
    items: [
      { keys: [[FAVORITE_MOD, "D"]], label: "Add or remove the open tool" },
      { keys: [[FAVORITE_MOD]], label: "Show shortcut numbers" },
      { keys: [["⌥", "↑"], ["⌥", "↓"]], label: "Move the focused favorite" },
    ],
  },
  {
    title: "App",
    items: [
      // Same keys as LAUNCHER_SHORTCUT in launcher.ts.
      { keys: [isApple() ? ["⌥", "Space"] : ["⌃", "⇧", "Space"]], label: "Launcher, from any app" },
      { keys: [["⌘", ","]], label: "Settings" },
      { keys: [["⌘", "/"]], label: "Keyboard shortcuts" },
      { keys: [["Esc"]], label: "Close a dialog or the palette" },
    ],
  },
  {
    title: "GitLab",
    items: [{ keys: [["⌘", "R"]], label: "Reload the open tab" }],
  },
  {
    title: "Scratchpad",
    items: [
      { keys: [["⌘", "D"]], label: "Select the next match" },
      { keys: [["⇧", "⌥", "F"]], label: "Format" },
      { keys: [["⌘", "S"]], label: "Save to a file" },
    ],
  },
  {
    title: "Editors",
    items: [
      { keys: [["Tab"], ["⇧", "Tab"]], label: "Indent / outdent" },
      { keys: [["⌘", "Z"], ["⌘", "⇧", "Z"]], label: "Undo / redo" },
      { keys: [["⌘", "F"]], label: "Find and replace" },
      { keys: [["⌘", "Click"]], label: "Add a cursor" },
    ],
  },
];

/** Keys the browser owns, or that need the app. */
const APP_ONLY = new Set(["Cycle favorites", "Back / forward", "Launcher, from any app", "Reload the open tab"]);

export const SHORTCUT_GROUPS: ShortcutGroup[] = isWeb
  ? ALL_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !APP_ONLY.has(i.label)) })).filter((g) => g.items.length)
  : ALL_GROUPS;

/**
 * ⌘E collapses / expands the sidebar (the View menu's accelerator in the app). ⌃⌘S, the older key, still works
 * and is always handled by the page. By physical key, so any layout works.
 */
export const isSidebarKey = (e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">) =>
  onlyMod(e) && e.code === "KeyE";
export const isSidebarAliasKey = (e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">) =>
  e.metaKey && e.ctrlKey && !e.altKey && !e.shiftKey && e.code === "KeyS";

/** ⌘/ (by physical key), otherwise false. */
export const isShortcutsKey = (e: Pick<KeyboardEvent, "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">) =>
  onlyMod(e) && e.code === "Slash";
