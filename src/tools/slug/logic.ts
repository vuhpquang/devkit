import { removeDiacritics } from "../../lib/diacritics";

/** One slug per line. */
export function slugify(text: string, separator: string, lower: boolean): string {
  return text
    .split("\n")
    .map((l) => {
      const words = removeDiacritics(l).replace(/['’]/g, "").replace(/&/g, " and ").split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(separator);
      return lower ? words.toLowerCase() : words;
    })
    .join("\n");
}
