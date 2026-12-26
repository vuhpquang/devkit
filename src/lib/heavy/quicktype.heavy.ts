import { InputData, jsonInputForTargetLanguage, quicktype, type LanguageName, type RendererOptions } from "quicktype-core";

/** Type declarations for a JSON sample. */
export async function jsonTypes(json: string, lang: LanguageName, name: string, options: Record<string, unknown>): Promise<string> {
  const input = jsonInputForTargetLanguage(lang);
  await input.addSource({ name, samples: [json] });
  const inputData = new InputData();
  inputData.addInput(input);
  const out = await quicktype({ inputData, lang, rendererOptions: options as RendererOptions, inferDateTimes: false, inferEnums: false, inferUuids: false, inferIntegerStrings: false, inferBooleanStrings: false });
  return out.lines.join("\n");
}
