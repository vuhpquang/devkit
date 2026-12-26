type Schema = Record<string, unknown>;

const FORMATS: [string, RegExp][] = [
  ["date-time", /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/],
  ["date", /^\d{4}-\d\d-\d\d$/],
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ["uri", /^https?:\/\/\S+$/],
];

const typesOf = (s: Schema): string[] => (s.type === undefined ? [] : Array.isArray(s.type) ? (s.type as string[]) : [s.type as string]);

/** One schema that accepts what both accept. */
function merge(a: Schema, b: Schema): Schema {
  let types = [...new Set([...typesOf(a), ...typesOf(b)])];
  if (types.includes("number")) types = types.filter((t) => t !== "integer");
  const out: Schema = {};
  if (types.length) out.type = types.length === 1 ? types[0] : types;
  // A format holds only when every string sample has it.
  const strings = [a, b].filter((s) => typesOf(s).includes("string"));
  if (strings.length && strings.every((s) => s.format === strings[0].format) && strings[0].format) out.format = strings[0].format;
  const objects = [a, b].filter((s) => s.properties) as { properties: Record<string, Schema>; required?: string[] }[];
  if (objects.length) {
    const props = new Map<string, Schema>();
    for (const o of objects) for (const [k, v] of Object.entries(o.properties)) props.set(k, props.has(k) ? merge(props.get(k)!, v) : v);
    out.properties = Object.fromEntries(props);
    const required = [...props.keys()].filter((k) => objects.every((o) => o.required?.includes(k)));
    if (required.length) out.required = required;
  }
  const items = [a, b].map((s) => s.items as Schema | undefined).filter((x) => x !== undefined);
  if (items.length) out.items = items.length === 2 ? merge(items[0], items[1]) : items[0];
  return out;
}

function infer(v: unknown, formats: boolean): Schema {
  if (v === null) return { type: "null" };
  if (Array.isArray(v)) return { type: "array", ...(v.length ? { items: v.map((x) => infer(x, formats)).reduce(merge) } : {}) };
  switch (typeof v) {
    case "object": {
      const entries = Object.entries(v as object);
      return { type: "object", properties: Object.fromEntries(entries.map(([k, x]) => [k, infer(x, formats)])), ...(entries.length ? { required: entries.map(([k]) => k) } : {}) };
    }
    case "number":
      return { type: Number.isInteger(v) ? "integer" : "number" };
    case "string": {
      const f = formats && FORMATS.find(([, re]) => re.test(v));
      return f ? { type: "string", format: f[0] } : { type: "string" };
    }
    default:
      return { type: typeof v };
  }
}

/** A schema that a JSON sample satisfies; items of a list are merged, keys missing from some are optional. */
export const schemaFrom = (json: string, formats = true): Schema => ({ $schema: "https://json-schema.org/draft/2020-12/schema", ...infer(JSON.parse(json), formats) });
