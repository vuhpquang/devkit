/** TypeScript's own `lib.*.d.ts` files as text: what `Promise`, `Array` or `document` are. Only the worker imports this. */
const files = import.meta.glob<string>("/node_modules/typescript/lib/lib.*.d.ts", { query: "?raw", import: "default", eager: true });

export const TS_LIBS: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, text]) => [`/lib/${path.split("/").pop()}`, text]),
);
