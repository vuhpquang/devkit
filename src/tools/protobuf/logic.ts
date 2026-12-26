/** Reads protobuf bytes without their .proto file: numbers and nesting are certain, types are the best guess. */

export type WireValue =
  | { kind: "varint"; value: bigint }
  | { kind: "fixed64" | "fixed32"; bytes: Uint8Array }
  | { kind: "text"; value: string }
  | { kind: "message"; fields: Field[] }
  | { kind: "bytes"; bytes: Uint8Array };
export interface Field {
  no: number;
  value: WireValue;
}

/** Hex (with spaces, commas, 0x, colons) or Base64. */
export function readBytes(input: string): Uint8Array {
  const hex = input.replace(/0x|\\x/gi, "").replace(/[\s,:]/g, "");
  if (!hex) return new Uint8Array();
  if (/^[0-9a-f]+$/i.test(hex) && hex.length % 2 === 0) return Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
  try {
    const b64 = input.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    throw new Error("This is neither hex nor Base64.");
  }
}

/** Without the 5-byte frame that gRPC puts before a message. */
export function unframe(b: Uint8Array): { bytes: Uint8Array; framed: boolean } {
  const framed = b.length >= 5 && b[0] === 0 && new DataView(b.buffer, b.byteOffset).getUint32(1) === b.length - 5;
  return { bytes: framed ? b.subarray(5) : b, framed };
}

export function decodeFields(b: Uint8Array, depth = 0): Field[] {
  let i = 0;
  const varint = (): bigint => {
    let v = 0n;
    for (let shift = 0n; ; shift += 7n) {
      if (i >= b.length) throw new Error("The message ends in the middle of a number.");
      if (shift > 63n) throw new Error("A number is longer than 64 bits.");
      const x = b[i++];
      v |= BigInt(x & 127) << shift;
      if (x < 128) return BigInt.asUintN(64, v);
    }
  };
  const take = (n: number): Uint8Array => {
    if (i + n > b.length) throw new Error(`The message ends early: ${n} bytes were announced, ${b.length - i} are left.`);
    i += n;
    return b.subarray(i - n, i);
  };
  const out: Field[] = [];
  while (i < b.length) {
    const at = i;
    const tag = varint();
    const no = Number(tag >> 3n);
    const type = Number(tag & 7n);
    if (no === 0 || no > 536870911) throw new Error(`Byte ${at} isn't the start of a field: this may not be protobuf.`);
    if (type === 0) out.push({ no, value: { kind: "varint", value: varint() } });
    else if (type === 1) out.push({ no, value: { kind: "fixed64", bytes: take(8) } });
    else if (type === 5) out.push({ no, value: { kind: "fixed32", bytes: take(4) } });
    else if (type === 2) out.push({ no, value: guess(take(Number(varint())), depth) });
    else throw new Error(`Byte ${at} has the unknown wire type ${type}: this may not be protobuf.`);
  }
  return out;
}

function guess(b: Uint8Array, depth: number): WireValue {
  if (!b.length) return { kind: "text", value: "" };
  let text: string | null = null;
  try {
    const t = new TextDecoder("utf-8", { fatal: true }).decode(b);
    // eslint-disable-next-line no-control-regex
    if (!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(t)) text = t;
  } catch {
    /* not text */
  }
  if (text !== null) return { kind: "text", value: text };
  if (depth < 60) {
    try {
      return { kind: "message", fields: decodeFields(b, depth + 1) };
    } catch {
      /* not a message */
    }
  }
  return { kind: "bytes", bytes: b };
}

export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join(" ");
const short = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toPrecision(n === Math.fround(n) ? 7 : 15))));

/** Like `protoc --decode_raw`, with the other readings of a value as a comment. */
export function printFields(fields: Field[], indent = ""): string {
  return fields
    .map(({ no, value: v }) => {
      const p = `${indent}${no}`;
      switch (v.kind) {
        case "varint": {
          const notes: string[] = [];
          if (v.value > 0x7fffffffffffffffn) notes.push(`int64 ${BigInt.asIntN(64, v.value)}`);
          if (v.value > 1000000000n && v.value < 4000000000n) notes.push(new Date(Number(v.value) * 1000).toISOString().replace(".000", ""));
          else if (v.value > 1000000000000n && v.value < 4000000000000n) notes.push(new Date(Number(v.value)).toISOString());
          return `${p}: ${v.value}${notes.length ? `  // ${notes.join(", ")}` : ""}\n`;
        }
        case "fixed64": {
          const d = new DataView(v.bytes.buffer, v.bytes.byteOffset, 8);
          return `${p}: ${short(d.getFloat64(0, true))}  // double, or fixed64 ${d.getBigUint64(0, true)}\n`;
        }
        case "fixed32": {
          const d = new DataView(v.bytes.buffer, v.bytes.byteOffset, 4);
          return `${p}: ${short(d.getFloat32(0, true))}  // float, or fixed32 ${d.getUint32(0, true)}\n`;
        }
        case "text":
          return `${p}: ${JSON.stringify(v.value)}\n`;
        case "bytes":
          return `${p}: <${toHex(v.bytes)}>  // ${v.bytes.length} bytes\n`;
        case "message":
          return `${p} {\n${printFields(v.fields, `${indent}  `)}${indent}}\n`;
      }
    })
    .join("");
}
