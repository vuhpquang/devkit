/**
 * Which DevKit this is. `isWeb` is true only in the build for devkit.vuhpquang.com (`npm run build:web`); the app and
 * `npm run dev` are false. It is a build-time constant, so the app's bundle drops the web-only branches.
 */
export const isWeb: boolean = __WEB__;

const isApple = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** "⌘K" as this keyboard names it: unchanged on Apple devices and in the app, "Ctrl+K" on the web elsewhere. */
export function shortcut(text: string, apple = !isWeb || isApple()): string {
  if (apple) return text;
  return text.replace(/⌘/g, "Ctrl+").replace(/⌥/g, "Alt+").replace(/⇧/g, "Shift+").replace(/⌃/g, "Ctrl+").replace(/\+(?=$|[\s)])/g, "");
}

type Mods = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** Only the main modifier is down: ⌘, or Ctrl on the web away from Apple devices. */
export function onlyMod(e: Mods, apple = !isWeb || isApple()): boolean {
  return (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey && !e.shiftKey;
}

/** Only ⌥ / Alt is down. The web uses it for favorites, since browsers keep ⌘1…⌘9 and ⌘D for themselves. */
export const onlyAlt = (e: Mods): boolean => e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;

/** The modifier in front of the favorite keys (0…9 and D). */
export const FAVORITE_MOD = isWeb ? "⌥" : "⌘";
