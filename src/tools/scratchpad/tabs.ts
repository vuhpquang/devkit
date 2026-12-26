import { LANGUAGES, type Lang } from "../../lib/ui";

export interface Tab {
  id: number;
  name: string;
  text: string;
  /** "auto" follows the text. */
  lang: Lang | "auto";
}
export interface Pad {
  tabs: Tab[];
  active: number;
}

export function newTab(tabs: Tab[], text = "", name?: string, lang: Tab["lang"] = "auto"): Tab {
  const id = Math.max(0, ...tabs.map((t) => t.id)) + 1;
  const used = new Set(tabs.map((t) => t.name));
  let n = 1;
  while (used.has(`Untitled ${n}`)) n++;
  return { id, name: name ?? `Untitled ${n}`, text, lang };
}

export const emptyPad = (): Pad => {
  const t = newTab([]);
  return { tabs: [t], active: t.id };
};

/** What was stored, or a fresh pad when it isn't one. */
export function parsePad(v: unknown): Pad {
  const p = v as Partial<Pad> | null;
  const langs = new Set<string>(["auto", ...LANGUAGES.map((l) => l.value)]);
  const tabs = (Array.isArray(p?.tabs) ? p.tabs : []).filter(
    (t): t is Tab => !!t && typeof t.id === "number" && typeof t.name === "string" && typeof t.text === "string" && langs.has(t.lang),
  );
  if (!tabs.length) return emptyPad();
  return { tabs, active: tabs.some((t) => t.id === p!.active) ? p!.active! : tabs[0].id };
}

/** Closes a tab; the one after it (or before) takes its place, and the last one closed leaves an empty tab. */
export function closeTab(p: Pad, id: number): Pad {
  const i = p.tabs.findIndex((t) => t.id === id);
  const tabs = p.tabs.filter((t) => t.id !== id);
  if (!tabs.length) return emptyPad();
  return { tabs, active: p.active === id ? tabs[Math.min(i, tabs.length - 1)].id : p.active };
}
