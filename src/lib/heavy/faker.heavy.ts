import { generate, type JsonSchema } from "json-schema-faker";

/** Sample data for a JSON Schema; the same seed gives the same data. */
export async function sampleData(schema: unknown, seed: number, optionals: boolean): Promise<string> {
  const v = await generate(schema as JsonSchema, {
    seed,
    alwaysFakeOptionals: optionals,
    minLength: 1,
    minItems: 1,
    maxItems: 4,
    // Another file or web address is never fetched: DevKit's local tools don't touch the network.
    refResolver: () => Promise.reject(new Error("This schema refers to another file. Put that part under $defs.")),
  });
  return JSON.stringify(v, null, 2) ?? "";
}
