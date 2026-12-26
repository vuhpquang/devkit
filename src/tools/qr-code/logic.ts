export type Kind = "text" | "wifi";
export interface Wifi {
  ssid: string;
  password: string;
  security: "WPA" | "WEP" | "nopass";
  hidden: boolean;
}

/** What phones read as "join this network". */
export function wifiText(w: Wifi): string {
  const esc = (s: string) => s.replace(/([\\;,":])/g, "\\$1");
  return `WIFI:T:${w.security};S:${esc(w.ssid)};${w.security === "nopass" ? "" : `P:${esc(w.password)};`}${w.hidden ? "H:true;" : ""};`;
}

/** A web address in a code that was read, to offer opening it. Nothing but http(s). */
export function linkIn(text: string): string | null {
  try {
    const u = new URL(text.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Sizes to try when reading: a code in a big photo is often found only once it is smaller. */
export function scales(width: number, height: number): number[] {
  const side = Math.max(width, height);
  return [...new Set([1600, 1000, 600, 300].map((t) => Math.min(1, t / side)))];
}
