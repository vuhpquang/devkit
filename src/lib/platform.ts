/**
 * Which DevKit this is. `isWeb` is true only in the build for devkit.vuhpquang.com (`npm run build:web`); the app and
 * `npm run dev` are false. It is a build-time constant, so the app's bundle drops the web-only branches.
 */
export const isWeb: boolean = __WEB__;

/** An Apple machine (the Mac app, or a browser on a Mac / iPhone / iPad). */
export const isApple = (): boolean =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** "⌘K" as this keyboard names it: unchanged on Apple devices, "Ctrl+K" on Windows and Linux (app or web). */
export function shortcut(text: string, apple = isApple()): string {
  if (apple) return text;
  return text.replace(/⌘/g, "Ctrl+").replace(/⌥/g, "Alt+").replace(/⇧/g, "Shift+").replace(/⌃/g, "Ctrl+").replace(/\+(?=$|[\s)])/g, "");
}

type Mods = Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** Only the main modifier is down: ⌘ on a Mac, Ctrl elsewhere. */
export function onlyMod(e: Mods, apple = isApple()): boolean {
  return (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey) && !e.altKey && !e.shiftKey;
}

/** Only ⌥ / Alt is down. The web uses it for favorites, since browsers keep ⌘1…⌘9 and ⌘D for themselves. */
export const onlyAlt = (e: Mods): boolean => e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;

/** The favorite keys (0…9 and D) go with ⌥ / Alt on the web and in the Windows and Linux apps, with ⌘ in the Mac app. */
export const favoritesUseAlt = (apple = isApple()): boolean => isWeb || !apple;

/** The modifier in front of the favorite keys, for labels. */
export const FAVORITE_MOD = favoritesUseAlt() ? "⌥" : "⌘";

/** How a text names the machine: "stored on this Mac only", "on this computer" elsewhere. */
export const THIS_DEVICE = isApple() ? "this Mac" : "this computer";

/**
 * Whether a tool can run on this machine's OS. Tools that drive macOS itself (networksetup, pf, /etc/hosts, lsof and
 * ping paths) need a Mac. The web keeps them listed with a Mac badge (`appOnly`), so callers check `isWeb` first.
 */
export function toolRunsHere(tool: { macOnly?: boolean }, mac: boolean = isApple()): boolean {
  return mac || !tool.macOnly;
}
