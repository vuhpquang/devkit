export type Kind = "hidden" | "direction" | "space" | "lookalike" | "control" | "normal";
export interface CharInfo {
  /** Position in the text, in UTF-16 units. */
  at: number;
  line: number;
  column: number;
  char: string;
  code: string;
  name: string;
  kind: Kind;
  utf8: string;
}

const NAMES: Record<number, [string, Kind]> = {
  0x00a0: ["No-break space", "space"], 0x1680: ["Ogham space", "space"], 0x2000: ["En quad", "space"], 0x2001: ["Em quad", "space"], 0x2002: ["En space", "space"], 0x2003: ["Em space", "space"],
  0x2004: ["Three-per-em space", "space"], 0x2005: ["Four-per-em space", "space"], 0x2006: ["Six-per-em space", "space"], 0x2007: ["Figure space", "space"], 0x2008: ["Punctuation space", "space"],
  0x2009: ["Thin space", "space"], 0x200a: ["Hair space", "space"], 0x202f: ["Narrow no-break space", "space"], 0x205f: ["Mathematical space", "space"], 0x3000: ["Ideographic space", "space"],
  0x2028: ["Line separator", "hidden"], 0x2029: ["Paragraph separator", "hidden"],
  0x00ad: ["Soft hyphen", "hidden"], 0x034f: ["Combining grapheme joiner", "hidden"], 0x115f: ["Hangul choseong filler", "hidden"], 0x1160: ["Hangul jungseong filler", "hidden"], 0x3164: ["Hangul filler", "hidden"], 0xffa0: ["Halfwidth Hangul filler", "hidden"],
  0x180e: ["Mongolian vowel separator", "hidden"], 0x200b: ["Zero-width space", "hidden"], 0x200c: ["Zero-width non-joiner", "hidden"], 0x200d: ["Zero-width joiner", "hidden"], 0x2060: ["Word joiner", "hidden"],
  0x2061: ["Function application", "hidden"], 0x2062: ["Invisible times", "hidden"], 0x2063: ["Invisible separator", "hidden"], 0x2064: ["Invisible plus", "hidden"], 0xfeff: ["Byte order mark", "hidden"], 0xfffc: ["Object replacement", "hidden"], 0xfffd: ["Replacement character", "hidden"],
  0x061c: ["Arabic letter mark", "direction"], 0x200e: ["Left-to-right mark", "direction"], 0x200f: ["Right-to-left mark", "direction"], 0x202a: ["Left-to-right embedding", "direction"], 0x202b: ["Right-to-left embedding", "direction"],
  0x202c: ["Pop directional formatting", "direction"], 0x202d: ["Left-to-right override", "direction"], 0x202e: ["Right-to-left override", "direction"], 0x2066: ["Left-to-right isolate", "direction"], 0x2067: ["Right-to-left isolate", "direction"], 0x2068: ["First strong isolate", "direction"], 0x2069: ["Pop directional isolate", "direction"],
};
const CONTROL = ["Null", "Start of heading", "Start of text", "End of text", "End of transmission", "Enquiry", "Acknowledge", "Bell", "Backspace", "Tab", "Line feed", "Vertical tab", "Form feed", "Carriage return", "Shift out", "Shift in", "Data link escape", "Device control 1", "Device control 2", "Device control 3", "Device control 4", "Negative acknowledge", "Synchronous idle", "End of block", "Cancel", "End of medium", "Substitute", "Escape", "File separator", "Group separator", "Record separator", "Unit separator"];
/** Letters of other alphabets that look like Latin ones. */
const LOOKALIKE: Record<string, string> = Object.fromEntries(
  [..."аaеeоoрpсcхxуyіiјjѕsԁdԛqԝwһhАAВBЕEКKМMНHОOРPСCТTХXІIЈJЅSΑAΒBΕEΖZΗHΙIΚKΜMΝNΟOΡPΤTΥYΧXοoνv"].reduce<[string, string][]>((all, c, i, s) => (i % 2 ? all : [...all, [c, s[i + 1]]]), []),
);
const SCRIPTS = ["Latin", "Cyrillic", "Greek", "Han", "Hiragana", "Katakana", "Hangul", "Thai", "Arabic", "Hebrew", "Devanagari", "Khmer", "Lao"].map((s) => [s, new RegExp(`\\p{Script=${s}}`, "u")] as const);

function describe(c: string, cp: number, latin: boolean): [string, Kind] {
  if (NAMES[cp]) return NAMES[cp];
  if (cp < 32) return [CONTROL[cp], cp === 9 || cp === 10 || cp === 13 ? "normal" : "control"];
  if (cp === 127 || (cp > 127 && cp < 160)) return ["Control character", "control"];
  if (cp >= 0xe0000 && cp <= 0xe007f) return ["Tag character", "hidden"];
  if ((cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0100 && cp <= 0xe01ef)) return ["Variation selector", "hidden"];
  if (cp >= 0xe000 && cp <= 0xf8ff) return ["Private use", "hidden"];
  if (LOOKALIKE[c] && latin) return [`${/\p{Script=Greek}/u.test(c) ? "Greek" : "Cyrillic"} letter that looks like ${LOOKALIKE[c]}`, "lookalike"];
  if (cp === 32) return ["Space", "normal"];
  if (/\p{Extended_Pictographic}/u.test(c) && cp > 255) return ["Emoji or pictograph", "normal"];
  if (/\p{M}/u.test(c)) return ["Combining mark", "normal"];
  const script = SCRIPTS.find(([, re]) => re.test(c))?.[0];
  const what = /\p{Lu}/u.test(c) ? "capital letter" : /\p{L}/u.test(c) ? "letter" : /\p{N}/u.test(c) ? "digit" : /\p{P}/u.test(c) ? "punctuation" : /\p{S}/u.test(c) ? "symbol" : /\p{Cn}/u.test(c) ? "unassigned" : "character";
  return [script ? `${script} ${what}` : what[0].toUpperCase() + what.slice(1), "normal"];
}

/** Every character with what it is. A joiner or selector inside an emoji is part of it, not a hidden character. */
export function inspect(text: string): CharInfo[] {
  const enc = new TextEncoder();
  const chars = [...text];
  const out: CharInfo[] = [];
  let at = 0;
  let line = 1;
  let column = 1;
  // Cyrillic text is not suspicious by itself: a look-alike counts inside a word that also has Latin letters.
  const latinWord: boolean[] = [];
  for (let i = 0; i < chars.length; ) {
    let j = i;
    while (j < chars.length && /[\p{L}\p{M}\p{N}_]/u.test(chars[j])) j++;
    const mixed = chars.slice(i, j).some((c) => /[A-Za-z]/.test(c));
    for (; i < j; i++) latinWord[i] = mixed;
    if (i === j) i++;
  }
  chars.forEach((c, i) => {
    const cp = c.codePointAt(0)!;
    let [name, kind] = describe(c, cp, latinWord[i]);
    const inEmoji = (cp === 0x200d || cp === 0xfe0f || cp === 0xfe0e) && i > 0 && /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f#*0-9]/u.test(chars[i - 1]);
    if (inEmoji) [name, kind] = [`${name} (part of an emoji)`, "normal"];
    out.push({ at, line, column, char: c, code: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`, name, kind, utf8: [...enc.encode(c)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ") });
    at += c.length;
    if (c === "\n") [line, column] = [line + 1, 1];
    else column++;
  });
  return out;
}

/** The text without what can't be seen: odd spaces become a space, look-alikes their Latin letter. */
export const clean = (chars: CharInfo[]): string =>
  chars.map((c) => (c.kind === "normal" ? c.char : c.kind === "space" ? " " : c.kind === "lookalike" ? LOOKALIKE[c.char] : c.name === "Line separator" || c.name === "Paragraph separator" ? "\n" : "")).join("");
