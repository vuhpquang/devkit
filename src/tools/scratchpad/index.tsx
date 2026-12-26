import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openSearchPanel, selectNextOccurrence } from "@codemirror/search";
import { Prec } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { FolderOpen, NotebookPen, Plus, Save, Search, WandSparkles, WrapText, X } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, CodeEditor, CopyButton, LANGUAGES, Notice, Panel, Select, Spinner, StatusLine, ToolBar, ToolPage, cx, languageOfFile, textStats, useEditorDefaults, type Lang } from "../../lib/ui";
import { useSavedDoc } from "../../lib/docs";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { decodeText, openFile, saveBytes, useFileDrop, type OpenedFile } from "../../lib/files";
import { canFormat, formatCode } from "../../lib/formatCode";
import { shortcut } from "../../lib/platform";
import { detectLanguage } from "./detect";
import { LINE_OPS, applyLineOp, type LineOp } from "./lines";
import { closeTab, newTab, parsePad, type Pad, type Tab } from "./tabs";

const langLabel = (l: Lang) => LANGUAGES.find((x) => x.value === l)!.label;

/** Closing a tab with text in it can be taken back for this long. */
const UNDO_MS = 8000;

function Scratchpad() {
  const doc = useSavedDoc<Pad>("pad");
  if (doc.initial === undefined)
    return (
      <div className="h-full grid place-items-center text-fg-muted">
        <Spinner size={18} />
      </div>
    );
  return <Pads initial={doc.initial} save={doc.save} failed={doc.failed} />;
}

function Pads({ initial, save, failed }: { initial: Pad | null; save: (p: () => Pad) => void; failed: boolean }) {
  const handoff = useHandoffText();
  const [pad, setPad] = useState<Pad>(() => {
    const p = parsePad(initial);
    if (handoff === undefined) return p;
    const t = newTab(p.tabs, handoff.text);
    return { tabs: [...p.tabs, t], active: t.id };
  });
  const defaults = useEditorDefaults();
  const [wrap, setWrap] = useSaved("wrap", defaults.wrap);
  const [error, setError] = useState<string | null>(null);
  const [closed, setClosed] = useState<Tab | null>(null);
  const [cursor, setCursor] = useState("");
  const views = useRef(new Map<number, EditorView>());

  const first = useRef(true);
  useEffect(() => {
    if (first.current && handoff === undefined) {
      first.current = false;
      return;
    }
    first.current = false;
    save(() => pad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pad, save]);
  useEffect(() => {
    if (!closed) return;
    const t = setTimeout(() => setClosed(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [closed]);

  const tab = pad.tabs.find((t) => t.id === pad.active)!;
  const detected = useMemo(() => detectLanguage(tab.text), [tab.text]);
  const lang = tab.lang === "auto" ? detected : tab.lang;
  const view = () => views.current.get(pad.active);

  const patch = useCallback((id: number, change: Partial<Tab>) => setPad((p) => ({ ...p, tabs: p.tabs.map((t) => (t.id === id ? { ...t, ...change } : t)) })), []);
  const add = (text = "", name?: string, l?: Lang) =>
    setPad((p) => {
      const t = newTab(p.tabs, text, name, l);
      return { tabs: [...p.tabs, t], active: t.id };
    });
  const close = (t: Tab) => {
    if (t.text.trim()) setClosed(t);
    setPad((p) => closeTab(p, t.id));
  };

  const load = (f: OpenedFile) => {
    try {
      add(decodeText(f.bytes), f.name, languageOfFile(f.name) ?? undefined);
      setError(null);
    } catch (e) {
      setError(`Couldn't open ${f.name}. ${(e as Error).message}`);
    }
  };
  const { dragging, dropProps } = useFileDrop(load, setError);

  /** Replaces a range as one undo step, leaving the cursor near where it was. */
  const replaceRange = (from: number, to: number, insert: string) => {
    const v = view();
    if (!v) return;
    const head = Math.min(v.state.selection.main.head, from + insert.length);
    v.dispatch({ changes: { from, to, insert }, selection: from === 0 && to === v.state.doc.length ? { anchor: head } : { anchor: from, head: from + insert.length }, scrollIntoView: true });
    v.focus();
  };

  const format = async () => {
    const v = view();
    if (!v) return;
    const before = v.state.doc.toString();
    try {
      const out = await formatCode(before, lang);
      // Typed meanwhile: that text wins.
      if (v.state.doc.toString() !== before) return;
      setError(null);
      if (out !== before) replaceRange(0, before.length, out);
    } catch (e) {
      setError(`Couldn't format this as ${langLabel(lang)}. ${(e as Error).message}`);
    }
  };

  const lineOp = (op: LineOp) => {
    const v = view();
    if (!v) return;
    const { from, to, empty } = v.state.selection.main;
    const a = empty ? 0 : v.state.doc.lineAt(from).from;
    const b = empty ? v.state.doc.length : v.state.doc.lineAt(to).to;
    replaceRange(a, b, applyLineOp(op, v.state.sliceDoc(a, b)));
  };

  const saveFile = async () => {
    const ext = LANGUAGES.find((l) => l.value === lang)!.ext;
    const name = /\.[a-z0-9]+$/i.test(tab.name) ? tab.name : `${tab.name}.${ext}`;
    try {
      const saved = await saveBytes(name, tab.text, "text/plain");
      if (saved) patch(tab.id, { name: saved });
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message ?? e}`);
    }
  };

  // The editor is created once per tab, so its keys reach the latest functions through a ref.
  const keys = useRef({ format, saveFile });
  keys.current = { format, saveFile };
  const extensions = useMemo(
    () =>
      Prec.highest(
        keymap.of([
          { key: "Mod-d", run: selectNextOccurrence, preventDefault: true },
          { key: "Mod-s", run: () => (void keys.current.saveFile(), true), preventDefault: true },
          { key: "Shift-Alt-f", run: () => (void keys.current.format(), true), preventDefault: true },
        ]),
      ),
    [],
  );

  const showCursor = (v: EditorView) => {
    const s = v.state.selection;
    const line = v.state.doc.lineAt(s.main.head);
    const selected = s.ranges.reduce((n, r) => n + r.to - r.from, 0);
    setCursor(
      `Line ${line.number.toLocaleString()}, column ${s.main.head - line.from + 1}` +
        (s.ranges.length > 1 ? ` · ${s.ranges.length} cursors` : "") +
        (selected ? ` · ${selected.toLocaleString()} selected` : ""),
    );
  };

  const formattable = canFormat(lang);
  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" icon={FolderOpen} onClick={() => openFile("Text").then((f) => f && load(f), (e) => setError(String(e.message ?? e)))}>
              Open…
            </Button>
            <Button size="sm" variant="ghost" icon={Save} label={shortcut("Save as a file (⌘S)")} disabled={!tab.text} onClick={() => void saveFile()}>
              Save…
            </Button>
            <CopyButton text={tab.text} withLabel />
          </>
        }
      >
        <Select aria-label="Language" value={tab.lang} onChange={(e) => patch(tab.id, { lang: e.target.value as Tab["lang"] })} className="w-44">
          <option value="auto">Auto: {langLabel(detected)}</option>
          {LANGUAGES.map((l) => (
            <option key={l.value} value={l.value}>
              {l.label}
            </option>
          ))}
        </Select>
        <Button
          variant="primary"
          icon={WandSparkles}
          label={formattable ? shortcut("Format (⇧⌥F)") : `${langLabel(lang)} can't be formatted`}
          disabled={!formattable || !tab.text.trim()}
          onClick={() => void format()}
        >
          Format
        </Button>
        <Button
          icon={Search}
          label={shortcut("Find and replace (⌘F)")}
          onClick={() => {
            const v = view();
            if (v) openSearchPanel(v);
          }}
        >
          Find
        </Button>
        <Select
          aria-label="Lines"
          title="Works on the selected lines, or on everything"
          value=""
          onChange={(e) => {
            const op = LINE_OPS.find((o) => o.id === e.target.value);
            if (op) lineOp(op);
          }}
          disabled={!tab.text}
          className="w-28"
        >
          <option value="">Lines…</option>
          {LINE_OPS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </Select>
        <Button
          variant="ghost"
          icon={WrapText}
          label={wrap ? "Don't wrap lines" : "Wrap lines"}
          aria-pressed={wrap}
          className={wrap ? "!text-accent-text !bg-accent-soft" : undefined}
          onClick={() => setWrap((w) => !w)}
        />
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      {failed && <Notice>Couldn't store your tabs on this device. Save them as files before you close DevKit.</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 flex flex-col rounded-lg", dragging && "ring-2 ring-accent")}>
        <Panel
          className="flex-1"
          footer={<StatusLine status={{ kind: "idle", text: cursor || "Paste or type anything" }} end={textStats(tab.text)} />}
          bodyClassName="flex flex-col"
        >
          <div className="flex items-center gap-1 h-9 px-1.5 border-b border-line bg-surface-2/70 shrink-0 overflow-x-auto [scrollbar-width:none]">
            <div role="tablist" aria-label="Scratch tabs" className="flex items-center gap-1">
              {pad.tabs.map((t) => (
                <TabButton key={t.id} tab={t} active={t.id === tab.id} onSelect={() => setPad((p) => ({ ...p, active: t.id }))} onClose={() => close(t)} onRename={(name) => patch(t.id, { name })} />
              ))}
            </div>
            <Button size="sm" variant="ghost" icon={Plus} label="New tab" onClick={() => add()} />
            {closed && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPad((p) => {
                    const id = newTab(p.tabs).id;
                    return { tabs: [...p.tabs, { ...closed, id }], active: id };
                  });
                  setClosed(null);
                }}
              >
                Reopen “{closed.name}”
              </Button>
            )}
          </div>
          {pad.tabs.map((t) => (
            <div key={t.id} className={cx("flex-1 min-h-0", t.id !== tab.id && "hidden")}>
              <CodeEditor
                value={t.text}
                onChange={(text) => patch(t.id, { text })}
                lang={t.id === tab.id ? lang : t.lang === "auto" ? "text" : t.lang}
                wrap={wrap}
                lineNumbers={defaults.lineNumbers}
                ariaLabel={t.name}
                autoFocus={t.id === tab.id}
                placeholder={shortcut("Paste code here. ⌘F finds and replaces, ⌘D selects the next match, ⇧⌥F formats.")}
                extensions={extensions}
                onReady={(v) => {
                  views.current.set(t.id, v);
                  const update = () => views.current.get(t.id) === v && showCursor(v);
                  v.dom.addEventListener("keyup", update);
                  v.dom.addEventListener("mouseup", update);
                }}
              />
            </div>
          ))}
        </Panel>
      </div>
    </ToolPage>
  );
}

function TabButton({ tab, active, onSelect, onClose, onRename }: { tab: Tab; active: boolean; onSelect: () => void; onClose: () => void; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const done = (value: string) => {
    setEditing(false);
    if (value.trim()) onRename(value.trim());
  };
  return (
    <div className={cx("group flex items-center h-7 rounded-sm shrink-0", active ? "bg-accent-soft text-accent-text" : "text-fg-muted hover:bg-surface-3")}>
      {editing ? (
        <input
          autoFocus
          aria-label="Tab name"
          defaultValue={tab.name}
          onFocus={(e) => e.target.select()}
          onBlur={(e) => done(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") done(e.currentTarget.value);
            if (e.key === "Escape") setEditing(false);
          }}
          className="h-full w-32 px-2 text-sm bg-surface border border-accent rounded-sm outline-none text-fg"
        />
      ) : (
        <button
          type="button"
          role="tab"
          aria-selected={active}
          title="Double-click to rename"
          onClick={onSelect}
          onDoubleClick={() => setEditing(true)}
          className="h-full pl-2.5 pr-1 text-sm font-medium max-w-44 truncate outline-none rounded-sm focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          {tab.name}
        </button>
      )}
      <button
        type="button"
        aria-label={`Close ${tab.name}`}
        onClick={onClose}
        className="grid place-items-center w-5 h-5 mr-1 rounded-xs opacity-60 hover:opacity-100 hover:bg-surface-3 outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        <X size={12} aria-hidden />
      </button>
    </div>
  );
}

export const tool: ToolDef = {
  id: "scratchpad",
  name: "Scratchpad",
  category: "Playgrounds",
  description: "An empty editor for pasted code: find, replace, format, sort lines",
  icon: NotebookPen,
  keywords: ["editor", "notepad", "scratch", "search", "replace", "find", "regex", "format", "prettier", "beautify", "sort lines", "code"],
  component: Scratchpad,
};
