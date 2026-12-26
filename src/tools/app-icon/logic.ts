import { strToU8, zipSync } from "fflate";

export type Platform = "ios" | "macos" | "android" | "web";
export const PLATFORMS: { value: Platform; label: string }[] = [
  { value: "ios", label: "iOS" },
  { value: "macos", label: "macOS" },
  { value: "android", label: "Android" },
  { value: "web", label: "Web" },
];

/** How a picture is made from the source. */
export interface Shot {
  path: string;
  size: number;
  /** Filled behind the icon: the App Store refuses transparency. */
  opaque?: boolean;
  /** Part of the side the icon takes (Android's adaptive and maskable icons are cropped by the system). */
  inset?: number;
  shape?: "square" | "circle" | "mac";
}

const MAC = [16, 32, 128, 256, 512];
const DENSITIES: [string, number][] = [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]];
const IOS_SET = "ios/AppIcon.appiconset";
const MAC_SET = "macos/AppIcon.appiconset";
const RES = "android/res";

export function shots(platforms: Platform[]): Shot[] {
  const out: Shot[] = [];
  if (platforms.includes("ios")) out.push({ path: `${IOS_SET}/icon-1024.png`, size: 1024, opaque: true });
  if (platforms.includes("macos")) {
    for (const s of MAC) for (const k of [1, 2]) out.push({ path: `${MAC_SET}/icon-${s}${k === 2 ? "@2x" : ""}.png`, size: s * k, shape: "mac" });
  }
  if (platforms.includes("android")) {
    for (const [d, k] of DENSITIES) {
      out.push({ path: `${RES}/mipmap-${d}/ic_launcher.png`, size: 48 * k });
      out.push({ path: `${RES}/mipmap-${d}/ic_launcher_round.png`, size: 48 * k, shape: "circle", opaque: true });
      // 108 dp with the middle 66 dp always visible.
      out.push({ path: `${RES}/mipmap-${d}/ic_launcher_foreground.png`, size: 108 * k, inset: 66 / 108 });
    }
    out.push({ path: "android/play-store-512.png", size: 512, opaque: true });
  }
  if (platforms.includes("web")) {
    out.push(
      { path: "web/favicon-16.png", size: 16 },
      { path: "web/favicon-32.png", size: 32 },
      { path: "web/favicon-48.png", size: 48 },
      { path: "web/apple-touch-icon.png", size: 180, opaque: true },
      { path: "web/icon-192.png", size: 192 },
      { path: "web/icon-512.png", size: 512 },
      { path: "web/icon-maskable-512.png", size: 512, opaque: true, inset: 0.8 },
    );
  }
  return out;
}

/** An .ico holding PNGs, as every browser since IE 11 reads them. */
export function ico(pngs: { size: number; bytes: Uint8Array }[]): Uint8Array {
  const head = 6 + pngs.length * 16;
  const out = new Uint8Array(head + pngs.reduce((n, p) => n + p.bytes.length, 0));
  const v = new DataView(out.buffer);
  v.setUint16(2, 1, true);
  v.setUint16(4, pngs.length, true);
  let at = head;
  pngs.forEach((p, i) => {
    const e = 6 + i * 16;
    out[e] = out[e + 1] = p.size >= 256 ? 0 : p.size;
    v.setUint16(e + 4, 1, true);
    v.setUint16(e + 6, 32, true);
    v.setUint32(e + 8, p.bytes.length, true);
    v.setUint32(e + 12, at, true);
    out.set(p.bytes, at);
    at += p.bytes.length;
  });
  return out;
}

export const WEB_HTML = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
`;

/** The text files that go with the pictures. */
export function extras(platforms: Platform[], background: string): Record<string, string> {
  const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
  const info = { author: "xcode", version: 1 };
  const out: Record<string, string> = {};
  if (platforms.includes("ios")) out[`${IOS_SET}/Contents.json`] = json({ images: [{ filename: "icon-1024.png", idiom: "universal", platform: "ios", size: "1024x1024" }], info });
  if (platforms.includes("macos"))
    out[`${MAC_SET}/Contents.json`] = json({ images: MAC.flatMap((s) => [1, 2].map((k) => ({ filename: `icon-${s}${k === 2 ? "@2x" : ""}.png`, idiom: "mac", scale: `${k}x`, size: `${s}x${s}` }))), info });
  if (platforms.includes("android")) {
    const adaptive = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n`;
    out[`${RES}/mipmap-anydpi-v26/ic_launcher.xml`] = adaptive;
    out[`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`] = adaptive;
    out[`${RES}/values/ic_launcher_background.xml`] = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${background}</color>\n</resources>\n`;
  }
  if (platforms.includes("web")) {
    out["web/manifest.webmanifest"] = json({
      name: "App",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      theme_color: background,
      background_color: background,
      display: "standalone",
    });
    out["web/head.html"] = WEB_HTML;
  }
  return out;
}

export function pack(platforms: Platform[], background: string, pictures: Record<string, Uint8Array>): Uint8Array {
  const files: Record<string, Uint8Array> = { ...pictures };
  for (const [k, v] of Object.entries(extras(platforms, background))) files[k] = strToU8(v);
  if (platforms.includes("web")) files["web/favicon.ico"] = ico([16, 32, 48].map((size) => ({ size, bytes: pictures[`web/favicon-${size}.png`] })));
  return zipSync(files, { level: 0 });
}
