/** Removes metadata from JPEG, PNG and WebP by dropping parts of the file: the picture itself is never re-encoded. */

export interface Stripped {
  bytes: Uint8Array;
  /** What went, for people: "Exif", "XMP"… */
  removed: string[];
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const join = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** The orientation tag in an Exif block that starts at its TIFF header. */
export function orientation(tiff: Uint8Array): number {
  if (tiff.length < 14) return 1;
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.length);
  const little = ascii(tiff, 0, 2) === "II";
  const ifd = v.getUint32(4, little);
  if (ifd + 2 > tiff.length) return 1;
  const n = v.getUint16(ifd, little);
  for (let i = 0; i < n; i++) {
    const at = ifd + 2 + i * 12;
    if (at + 12 > tiff.length) break;
    if (v.getUint16(at, little) === 0x0112) return v.getUint16(at + 8, little);
  }
  return 1;
}

/** Exif with nothing but the orientation: without it a phone photo would lie on its side. */
export function orientationTiff(o: number): Uint8Array {
  return Uint8Array.of(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0);
}

function jpeg(b: Uint8Array): Stripped {
  const parts: Uint8Array[] = [b.subarray(0, 2)];
  const removed = new Set<string>();
  let turned = 1;
  let i = 2;
  const broken = () => new Error("This JPEG is damaged.");
  for (;;) {
    if (i + 2 > b.length || b[i] !== 0xff) throw broken();
    if (b[i + 1] === 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    if (m === 0xd9) {
      parts.push(b.subarray(i, i + 2));
      // Phones put more pictures (depth, previews) with their own metadata behind the end.
      if (b.length - i - 2 > 16) removed.add("Embedded extras");
      break;
    }
    if (i + 4 > b.length) throw broken();
    const len = (b[i + 2] << 8) | b[i + 3];
    const end = i + 2 + len;
    if (len < 2 || end > b.length) throw broken();
    const seg = b.subarray(i, end);
    const tag = ascii(b, i + 4, Math.min(32, len - 2));
    let drop = "";
    if (m === 0xe1) drop = tag.startsWith("Exif\0") ? "Exif" : "XMP";
    else if (m === 0xed) drop = "IPTC";
    else if (m === 0xfe) drop = "Comments";
    else if (m === 0xe2 && !tag.startsWith("ICC_PROFILE")) drop = "Embedded extras";
    // JFIF (e0), colour profile (e2) and Adobe's colour transform (ee) say how to show the picture.
    else if (m >= 0xe3 && m <= 0xef && m !== 0xee) drop = "App data";
    if (drop === "Exif") turned = orientation(seg.subarray(10));
    if (drop) removed.add(drop);
    else parts.push(seg);
    i = end;
    if (m === 0xda) {
      // The scan runs to the next real marker.
      const from = i;
      while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7) && b[i + 1] !== 0xff)) i++;
      if (i + 1 >= b.length) {
        // Cut off, but browsers still show it.
        parts.push(b.subarray(from));
        break;
      }
      parts.push(b.subarray(from, i));
    }
  }
  if (turned > 1 && turned <= 8) {
    const tiff = orientationTiff(turned);
    const len = tiff.length + 8;
    parts.splice(1, 0, Uint8Array.of(0xff, 0xe1, len >> 8, len & 255, 0x45, 0x78, 0x69, 0x66, 0, 0), tiff);
  }
  return { bytes: join(parts), removed: [...removed] };
}

const PNG_DROP: Record<string, string> = { tEXt: "Text", zTXt: "Text", iTXt: "Text", eXIf: "Exif", tIME: "Date" };

function png(b: Uint8Array): Stripped {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  const removed = new Set<string>();
  for (let i = 8; i + 12 <= b.length; ) {
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + v.getUint32(i);
    if (end > b.length) throw new Error("This PNG is damaged.");
    if (PNG_DROP[type]) removed.add(type === "iTXt" && ascii(b, i + 8, 17) === "XML:com.adobe.xmp" ? "XMP" : PNG_DROP[type]);
    else parts.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") {
      if (i < b.length) removed.add("Embedded extras");
      break;
    }
  }
  return { bytes: join(parts), removed: [...removed] };
}

function webp(b: Uint8Array): Stripped {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const parts: Uint8Array[] = [b.slice(0, 12)];
  const removed = new Set<string>();
  let turned = 1;
  let header: Uint8Array | null = null;
  for (let i = 12; i + 8 <= b.length; ) {
    const type = ascii(b, i, 4);
    const size = v.getUint32(i + 4, true);
    const end = Math.min(b.length, i + 8 + size + (size & 1));
    if (type === "EXIF") {
      const body = b.subarray(i + 8, end);
      turned = orientation(ascii(body, 0, 4) === "Exif" ? body.subarray(6) : body);
      removed.add("Exif");
    } else if (type === "XMP ") removed.add("XMP");
    else {
      const part = b.slice(i, end);
      if (type === "VP8X") header = part;
      parts.push(part);
    }
    i = end;
  }
  if (header) {
    header[8] &= ~0b1100;
    if (turned > 1 && turned <= 8) {
      header[8] |= 0b1000;
      const tiff = orientationTiff(turned);
      parts.push(Uint8Array.of(0x45, 0x58, 0x49, 0x46, tiff.length, 0, 0, 0), tiff);
    }
  }
  const out = join(parts);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return { bytes: out, removed: [...removed] };
}

/** null: DevKit doesn't clean this kind of file. */
export function strip(b: Uint8Array): Stripped | null {
  if (b[0] === 0xff && b[1] === 0xd8) return jpeg(b);
  if (ascii(b, 0, 8) === "\x89PNG\r\n\x1a\n") return png(b);
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return webp(b);
  return null;
}
