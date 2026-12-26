import {
  SearchQuery,
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  search,
  searchKeymap,
  setSearchQuery,
} from "@codemirror/search";
import { Prec, type EditorState, type Extension } from "@codemirror/state";
import { keymap, runScopeHandlers, type EditorView, type Panel, type ViewUpdate } from "@codemirror/view";
import { shortcut } from "../platform";

/** Past this many matches the count stops ("1,000+"), so a one-letter search in a big file stays quick. */
const COUNT_MAX = 1000;

export interface MatchCount {
  total: number;
  /** 1-based index of the selected match, 0 when none is. */
  current: number;
  more: boolean;
}

export function countMatches(state: EditorState, query: SearchQuery): MatchCount {
  const out: MatchCount = { total: 0, current: 0, more: false };
  if (!query.search || !query.valid) return out;
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  for (let m = cursor.next(); !m.done; m = cursor.next()) {
    if (out.total >= COUNT_MAX) {
      out.more = true;
      break;
    }
    out.total++;
    if (m.value.from === from && m.value.to === to) out.current = out.total;
  }
  return out;
}

export function countText(q: SearchQuery, c: MatchCount): string {
  if (!q.search) return "";
  if (!q.valid) return "Wrong regex";
  if (!c.total) return "No results";
  const total = c.more ? `${COUNT_MAX.toLocaleString()}+` : c.total.toLocaleString();
  return c.current ? `${c.current.toLocaleString()} of ${total}` : `${total} found`;
}

function el<K extends "div" | "span" | "input" | "button">(tag: K, props: Record<string, unknown>, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  e.append(...children);
  return e;
}

/** Find (and replace, in an editable editor), styled in index.css as `.dk-search`. */
function createPanel(view: EditorView): Panel {
  let query = getSearchQuery(view.state);
  const field = (label: string, value: string) => {
    const i = el("input", { className: "dk-search-field", placeholder: label, value, spellcheck: false, autocomplete: "off" });
    i.setAttribute("aria-label", label);
    return i;
  };
  const find = field("Find", query.search);
  find.setAttribute("main-field", "true");
  const replace = field("Replace with", query.replace);

  const button = (text: string, label: string, run: () => void, className = "") => {
    const b = el("button", { type: "button", className: `dk-search-btn ${className}`, title: label, onclick: run }, text);
    b.setAttribute("aria-label", label);
    return b;
  };
  const flag = (text: string, label: string, on: boolean) => {
    const b = button(text, label, () => {
      b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true"));
      commit();
    });
    b.setAttribute("aria-pressed", String(on));
    return b;
  };
  const isOn = (b: HTMLElement) => b.getAttribute("aria-pressed") === "true";
  const caseSensitive = flag("Aa", "Match case", query.caseSensitive);
  const wholeWord = flag("ab", "Whole word", query.wholeWord);
  const regexp = flag(".*", "Regular expression", query.regexp);
  const count = el("span", { className: "dk-search-count" });
  count.setAttribute("role", "status");

  function commit() {
    const next = new SearchQuery({
      search: find.value,
      replace: replace.value,
      caseSensitive: isOn(caseSensitive),
      wholeWord: isOn(wholeWord),
      regexp: isOn(regexp),
      // \n and \t in the fields mean what they say only in a regex.
      literal: !isOn(regexp),
    });
    if (next.eq(query)) return;
    query = next;
    view.dispatch({ effects: setSearchQuery.of(next) });
  }
  const showCount = () => {
    count.textContent = countText(query, countMatches(view.state, query));
    count.classList.toggle("dk-search-bad", !!query.search && !query.valid);
  };
  find.oninput = replace.oninput = commit;

  const go = (cmd: (v: EditorView) => boolean) => () => void cmd(view);
  const findRow = el(
    "div",
    { className: "dk-search-row" },
    find,
    caseSensitive,
    wholeWord,
    regexp,
    count,
    button("↑", shortcut("Previous (⇧↵)"), go(findPrevious)),
    button("↓", "Next (↵)", go(findNext)),
    button("✕", "Close (Esc)", go(closeSearchPanel)),
  );
  const dom = el("div", { className: "dk-search" }, findRow);
  if (!view.state.readOnly) {
    dom.append(
      el(
        "div",
        { className: "dk-search-row" },
        replace,
        button("Replace", "Replace this one (↵)", go(replaceNext), "dk-search-text"),
        button("Replace all", shortcut("Replace all (⌘↵)"), go(replaceAll), "dk-search-text"),
      ),
    );
  }
  dom.onkeydown = (e) => {
    if (runScopeHandlers(view, e, "search-panel")) return e.preventDefault();
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (e.target === find) (e.shiftKey ? findPrevious : findNext)(view);
    else if (e.target === replace) (e.metaKey || e.ctrlKey ? replaceAll : replaceNext)(view);
  };
  showCount();
  return {
    dom,
    top: true,
    mount: () => find.select(),
    update(u: ViewUpdate) {
      for (const tr of u.transactions)
        for (const effect of tr.effects)
          if (effect.is(setSearchQuery) && !effect.value.eq(query)) {
            query = effect.value;
            find.value = query.search;
            replace.value = query.replace;
            caseSensitive.setAttribute("aria-pressed", String(query.caseSensitive));
            wholeWord.setAttribute("aria-pressed", String(query.wholeWord));
            regexp.setAttribute("aria-pressed", String(query.regexp));
          }
      if (u.docChanged || u.selectionSet || u.transactions.some((t) => t.effects.some((x) => x.is(setSearchQuery)))) showCount();
    },
  };
}

/** ⌘F in every editor. ⌘D (select the next match) stays out: it is the shell's favorite key; Scratchpad adds it. */
export const editorSearch: Extension = [
  search({ createPanel, top: true }),
  Prec.high(keymap.of(searchKeymap.filter((k) => k.key !== "Mod-d"))),
];
