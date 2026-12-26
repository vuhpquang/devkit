import { expect, it } from "vitest";
import { orientation, orientationTiff, strip } from "./strip";

const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const seg = (m: number, body: number[]) => [0xff, m, (body.length + 2) >> 8, (body.length + 2) & 255, ...body];
const text = (b: Uint8Array) => String.fromCharCode(...b);

it("cleans a JPEG, keeps the picture, its colours and its orientation", () => {
  const scan = [...seg(0xda, [1, 2]), 5, 0xff, 0, 6, 0xff, 0xd0, 7];
  const src = [
    0xff, 0xd8, ...seg(0xe0, str("JFIF\0")), ...seg(0xe1, [...str("Exif\0\0"), ...orientationTiff(6)]), ...seg(0xe1, str("http://ns.adobe.com/xap/1.0/\0<x>GPS</x>")),
    ...seg(0xe2, str("ICC_PROFILE\0abc")), ...seg(0xe2, str("MPF\0abc")), ...seg(0xed, str("Photoshop 3.0\0")), ...seg(0xfe, str("secret")), ...seg(0xdb, [1]), ...scan, ...seg(0xc4, [9]), ...scan, 0xff, 0xd9,
    0xff, 0xd8, ...seg(0xe1, str("Exif\0\0second picture GPS")), 0xff, 0xd9,
  ];
  const r = strip(Uint8Array.from(src))!;
  expect(r.removed).toEqual(["Exif", "XMP", "Embedded extras", "IPTC", "Comments"]);
  expect(text(r.bytes)).not.toMatch(/GPS|secret|Photoshop|MPF/);
  expect(text(r.bytes)).toContain("ICC_PROFILE");
  const clean = [0xff, 0xd8, ...seg(0xe1, [...str("Exif\0\0"), ...orientationTiff(6)]), ...seg(0xe0, str("JFIF\0")), ...seg(0xe2, str("ICC_PROFILE\0abc")), ...seg(0xdb, [1]), ...scan, ...seg(0xc4, [9]), ...scan, 0xff, 0xd9];
  expect([...r.bytes]).toEqual(clean);
  expect(orientation(orientationTiff(6))).toBe(6);
  expect(strip(Uint8Array.from(clean))!.bytes).toEqual(Uint8Array.from(clean));
  expect(() => strip(Uint8Array.of(0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff))).toThrow("damaged");
});

it("cleans PNG and WebP", () => {
  const chunk = (t: string, d: number[]) => [0, 0, 0, d.length, ...str(t), ...d, 1, 2, 3, 4];
  const head = [0x89, ...str("PNG\r\n\x1a\n")];
  const p = strip(Uint8Array.from([...head, ...chunk("IHDR", [1]), ...chunk("tEXt", str("Author\0Lan")), ...chunk("eXIf", [1]), ...chunk("IDAT", [7]), ...chunk("IEND", [])]))!;
  expect([...p.bytes]).toEqual([...head, ...chunk("IHDR", [1]), ...chunk("IDAT", [7]), ...chunk("IEND", [])]);
  expect(p.removed).toEqual(["Text", "Exif"]);

  const riff = (t: string, d: number[]) => [...str(t), d.length, 0, 0, 0, ...d, ...(d.length % 2 ? [0] : [])];
  const body = [...riff("VP8X", [0b11100, 0, 0, 0, 1, 0, 0, 1, 0, 0]), ...riff("VP8 ", [1, 2, 3])];
  const w = strip(Uint8Array.from([...str("RIFF"), 99, 0, 0, 0, ...str("WEBP"), ...body, ...riff("EXIF", [1, 2]), ...riff("XMP ", [3])]))!;
  expect(w.bytes[4]).toBe(w.bytes.length - 8);
  expect(w.bytes[20]).toBe(0b10000);
  expect(text(w.bytes)).not.toMatch(/EXIF|XMP/);
  expect(strip(Uint8Array.of(0, 0, 0, 24))).toBeNull();
});
