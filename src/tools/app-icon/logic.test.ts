import { unzipSync } from "fflate";
import { expect, it } from "vitest";
import { ico, pack, shots, type Platform } from "./logic";

const ALL: Platform[] = ["ios", "macos", "android", "web"];

it("packs every picture its text files name", () => {
  const list = shots(ALL);
  expect(new Set(list.map((s) => s.path)).size).toBe(list.length);
  expect(list.every((s) => Number.isInteger(s.size))).toBe(true);
  const files = unzipSync(pack(ALL, "#112233", Object.fromEntries(list.map((s) => [s.path, Uint8Array.of(1, 2, 3)]))));
  const text = (p: string) => new TextDecoder().decode(files[p]);
  for (const set of ["ios", "macos"]) for (const i of JSON.parse(text(`${set}/AppIcon.appiconset/Contents.json`)).images) expect(files).toHaveProperty([`${set}/AppIcon.appiconset/${i.filename}`]);
  for (const i of JSON.parse(text("web/manifest.webmanifest")).icons) expect(files).toHaveProperty([`web${i.src}`]);
  expect(text("android/res/values/ic_launcher_background.xml")).toContain("#112233");
  expect(files["web/favicon.ico"].length).toBe(6 + 48 + 9);
  expect(Object.keys(unzipSync(pack(["ios"], "#fff", {})))).toEqual(["ios/AppIcon.appiconset/Contents.json"]);
});

it("writes a valid .ico directory", () => {
  const b = ico([{ size: 16, bytes: Uint8Array.of(9, 9) }, { size: 256, bytes: Uint8Array.of(7) }]);
  const v = new DataView(b.buffer);
  expect([v.getUint16(2, true), v.getUint16(4, true), b[6], b[22]]).toEqual([1, 2, 16, 0]);
  expect(b[v.getUint32(18, true)]).toBe(9);
  expect(b[v.getUint32(34, true)]).toBe(7);
});
