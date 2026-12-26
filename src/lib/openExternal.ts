import { openUrl } from "@tauri-apps/plugin-opener";
import { isWeb } from "./platform";

/** Opens a link in the default browser (Tauri); a new tab when running in a plain browser. */
export async function openExternal(url: string) {
  if (isWeb) {
    window.open(url, "_blank", "noopener");
    return;
  }
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}
