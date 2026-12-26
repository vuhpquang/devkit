import ExifReader from "exifreader";

export interface MetaGroup {
  name: string;
  rows: { label: string; value: string }[];
}
export interface Meta {
  groups: MetaGroup[];
  gps: { lat: number; lon: number } | null;
}

const NAMES: Record<string, string> = { exif: "Exif", iptc: "IPTC", xmp: "XMP", icc: "Colour profile", png: "PNG", pngText: "PNG text", pngFile: "PNG", file: "File", jfif: "JFIF", riff: "RIFF", gif: "GIF", photoshop: "Photoshop", makerNotes: "Maker notes", mpf: "Embedded pictures" };
const ORDER = ["exif", "gps", "xmp", "iptc", "makerNotes", "pngText", "png", "file", "icc", "jfif"];
/** Bulky or internal: they say nothing to people. */
const SKIP = /^(_raw|Thumbnail|MakerNote|PrintImageMatching|Exif IFD Pointer|GPS Info IFD Pointer|Interoperability IFD Pointer|Padding|OffsetSchema|Images|JPEGInterchangeFormat(Length)?)$/;

function valueOf(t: unknown): string {
  if (t === null || t === undefined) return "";
  if (Array.isArray(t)) return t.map(valueOf).filter(Boolean).join(", ");
  if (typeof t === "object") {
    const x = t as { description?: unknown; value?: unknown };
    if (typeof x.description === "string" && x.description && x.description !== "[object Object]") return x.description;
    if (typeof x.value === "string" || typeof x.value === "number") return String(x.value);
    return "";
  }
  return String(t);
}

export function readMeta(bytes: Uint8Array): Meta {
  let tags: Record<string, unknown>;
  try {
    tags = ExifReader.load(bytes.slice().buffer, { expanded: true }) as unknown as Record<string, unknown>;
  } catch (e) {
    // "No Exif data" is an answer, not a failure.
    if ((e as Error).name === "MetadataMissingError" || /No Exif data/.test((e as Error).message)) return { groups: [], gps: null };
    throw new Error("DevKit can't read metadata from this kind of file.");
  }
  const g = tags.gps as { Latitude?: number; Longitude?: number; Altitude?: number } | undefined;
  const gps = typeof g?.Latitude === "number" && typeof g.Longitude === "number" && Number.isFinite(g.Latitude + g.Longitude) ? { lat: g.Latitude, lon: g.Longitude } : null;
  const groups = Object.entries(tags)
    .filter(([k, v]) => k !== "gps" && k !== "Thumbnail" && v && typeof v === "object")
    .map(([k, v]) => ({
      key: k,
      name: NAMES[k] ?? k,
      rows: Object.entries(v as object)
        .filter(([label]) => !SKIP.test(label))
        .map(([label, t]) => ({ label, value: valueOf(t).slice(0, 600) }))
        .filter((r) => r.value.trim()),
    }))
    .filter((x) => x.rows.length)
    .sort((a, b) => (ORDER.indexOf(a.key) + 99) % 99 - ((ORDER.indexOf(b.key) + 99) % 99));
  return { groups: groups.map(({ name, rows }) => ({ name, rows })), gps };
}
