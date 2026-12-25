import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ChevronDown, ChevronUp, Eraser, FileDiff, FileText, FolderOpen, ListTree, RefreshCw } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, Button, EmptyState, Notice, ToolBar, ToolBarDivider, ToolPage, Toggle, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { compare, type Change, type ChangeKind, type Row, type Seg, type Side } from "./compare";
import { NO_DOCS, SAMPLE, isDocs, place, type Docs } from "./docs";
import { pickDoc, readPath, useDocDrop } from "./files";
import type { Doc } from "./model";

type Which = "left" | "right";
const LABEL: Record<Doc["kind"], string> = { html: "HTML", docx: "Word" };
const INDENT = ["", "pl-5", "pl-10", "pl-[60px]", "pl-20"];

function Segment({ s, side }: { s: Seg; side: Which }) {
  const strong = side === "left" ? "bg-diff-del-strong" : "bg-diff-add-strong";
  if (s.kind === "blank")
    return (
      <span className={cx("rounded-[3px] px-1 mx-0.5 italic select-none", strong)} title={`The other side has ${s.other}`}>
        blank
      </span>
    );
  return (
    <span
      title={s.kind === "field" ? `Matches ${s.other}` : undefined}
      className={cx(
        s.bold && "font-semibold",
        s.kind === "diff" && cx("rounded-[3px] box-decoration-clone", strong),
        s.kind === "field" && "rounded-[3px] bg-info-soft text-info underline decoration-dotted underline-offset-2",
      )}
    >
      {s.text}
    </span>
  );
}

function Cell({ side, row, value, missing }: { side: Which; row: Row; value: Side | null; missing: string }) {
  const tint = side === "left" ? "bg-diff-del" : "bg-diff-add";
  if (!value) return <div className={cx("dk-hatch", side === "left" && "border-r border-line")} role="note" aria-label={missing} />;
  return (
    <div className={cx("min-w-0 px-4 py-1.5", side === "left" && "border-r border-line", row.change && tint)}>
      <p
        className={cx(
          "selectable text-md leading-[1.6] [overflow-wrap:anywhere]",
          row.heading && "font-semibold",
          row.center ? "text-center" : INDENT[row.indent],
        )}
      >
        {value.marker && (
          <span className={cx("mr-1.5 text-fg-muted", value.markerDiffers && cx("rounded-[3px] text-fg", side === "left" ? "bg-diff-del-strong" : "bg-diff-add-strong"))}>
            {value.marker}
          </span>
        )}
        {value.segs.map((s, i) => (
          <Segment key={i} s={s} side={side} />
        ))}
      </p>
    </div>
  );
}

const RowView = memo(function RowView({ row, index, current, names }: { row: Row; index: number; current: boolean; names: Record<Which, string> }) {
  return (
    <div data-row={index} aria-current={current ? "true" : undefined} className="relative grid grid-cols-2">
      <Cell side="left" row={row} value={row.left} missing={`Not in ${names.left}`} />
      <Cell side="right" row={row} value={row.right} missing={`Not in ${names.right}`} />
      {current && <span aria-hidden className="absolute inset-0 border-2 border-accent pointer-events-none" />}
    </div>
  );
});

function Rows({ rows, only, currentRow, names }: { rows: Row[]; only: boolean; currentRow: number; names: Record<Which, string> }) {
  const out: React.ReactNode[] = [];
  let hidden = 0;
  const gap = (key: string) => {
    if (hidden)
      out.push(
        <div key={key} className="px-4 py-1 text-sm text-fg-faint bg-surface-2 border-y border-line">
          {hidden} matching {hidden === 1 ? "paragraph" : "paragraphs"}
        </div>,
      );
    hidden = 0;
  };
  rows.forEach((row, i) => {
    if (only && !row.change) return void hidden++;
    gap(`g${i}`);
    out.push(<RowView key={i} row={row} index={i} current={i === currentRow} names={names} />);
  });
  gap("end");
  return <>{out}</>;
}

function kindLabel(kind: ChangeKind, names: Record<Which, string>): { text: string; tone: "neutral" | "info" | "danger" | "success" } {
  if (kind === "edited") return { text: "Changed", tone: "neutral" };
  if (kind === "placeholder") return { text: "Missing placeholder", tone: "info" };
  return kind === "left" ? { text: `Only in ${names.left}`, tone: "danger" } : { text: `Only in ${names.right}`, tone: "success" };
}

function ChangeList({ changes, current, names, onPick }: { changes: Change[]; current: number; names: Record<Which, string>; onPick: (i: number) => void }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.children[current]?.scrollIntoView?.({ block: "nearest" });
  }, [current]);
  return (
    <section
      aria-label="Differences"
      className="flex flex-col min-h-0 rounded-lg border border-line bg-surface overflow-hidden max-h-[35%] min-[1080px]:max-h-none min-[1080px]:w-[248px] shrink-0"
    >
      <header className="flex items-center gap-2 h-9 px-3 border-b border-line bg-surface-2/70 shrink-0">
        <h2 className="text-sm font-semibold text-fg-muted uppercase tracking-[0.04em]">Differences</h2>
        <span className="text-sm text-fg-faint tabular-nums">{changes.length}</span>
      </header>
      <ul ref={list} className="flex-1 min-h-0 overflow-y-auto p-1.5 flex flex-col gap-0.5">
        {changes.map((c, i) => {
          const k = kindLabel(c.kind, names);
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => onPick(i)}
                aria-current={i === current ? "true" : undefined}
                className={cx(
                  "w-full text-left rounded-sm px-2.5 py-2 flex flex-col items-start gap-1 outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                  i === current ? "bg-accent-soft" : "hover:bg-surface-2",
                )}
              >
                <Badge tone={k.tone}>{k.text}</Badge>
                {c.where && <span className="text-sm text-fg-muted line-clamp-1 [overflow-wrap:anywhere]">{c.where}</span>}
                <span className="text-sm text-fg line-clamp-3 [overflow-wrap:anywhere]">
                  {c.before}
                  {c.before && c.after && <span className="text-fg-faint"> → </span>}
                  {c.after}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SideHeader({ doc, side, onOpen }: { doc: Doc | null; side: Which; onOpen: () => void }) {
  return (
    <header className={cx("flex items-center gap-2 h-9 pl-3 pr-1.5 min-w-0 bg-surface-2/70", side === "left" && "border-r border-line")}>
      <h2 className="text-sm font-semibold text-fg-muted uppercase tracking-[0.04em]">{doc ? LABEL[doc.kind] : side === "left" ? "HTML" : "Word"}</h2>
      <span className="text-sm text-fg-faint truncate flex-1" title={doc?.path ?? doc?.name}>
        {doc?.name}
      </span>
      <Button size="sm" variant="ghost" icon={FolderOpen} aria-label={`Open ${side} file`} onClick={onOpen}>
        Open…
      </Button>
    </header>
  );
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

function HtmlWordDiff() {
  const [docs, setDocs] = useSaved<Docs>("docs", NO_DOCS, { valid: isDocs });
  const [only, setOnly] = useSaved("only", false);
  const [listOpen, setListOpen] = useSaved("list", true);
  const [current, setCurrent] = useState(-1);
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const { left, right } = docs;

  const result = useMemo(() => (left && right ? compare(left.blocks, right.blocks) : null), [left, right]);
  const changes = result?.changes ?? [];
  const names = useMemo<Record<Which, string>>(() => {
    if (left && right && left.kind === right.kind) return { left: "left", right: "right" };
    return { left: LABEL[left?.kind ?? "html"], right: LABEL[right?.kind ?? "docx"] };
  }, [left, right]);

  const update = useCallback(
    (next: Docs | ((d: Docs) => Docs)) => {
      setError(null);
      setCurrent(-1);
      setDocs(next);
    },
    [setDocs],
  );
  const { dragging, dropProps } = useDocDrop(
    (dropped) => update((d) => place(d, dropped)),
    (e) => setError(message(e)),
  );

  const openInto = (side: Which) => async () => {
    try {
      const doc = await pickDoc();
      if (doc) update((d) => ({ ...d, [side]: doc }));
    } catch (e) {
      setError(message(e));
    }
  };
  const canReload = !!(left?.path || right?.path);
  const reload = async () => {
    const again = async (d: Doc | null) => {
      if (!d?.path) return d;
      try {
        return await readPath(d.path);
      } catch {
        throw new Error(`Couldn't read ${d.name} again. Open it once more.`);
      }
    };
    try {
      update({ left: await again(left), right: await again(right) });
    } catch (e) {
      setError(message(e));
    }
  };

  const goTo = (i: number) => {
    if (!changes.length) return;
    const n = (i + changes.length) % changes.length;
    setCurrent(n);
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>(`[data-row="${changes[n].row}"]`);
    if (box && row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.3;
  };

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" icon={RefreshCw} disabled={!canReload} title="Read both files from disk again" onClick={reload}>
              Reload
            </Button>
            <Button size="sm" variant="ghost" icon={FileText} onClick={() => update(SAMPLE)}>
              Sample
            </Button>
            <Button size="sm" variant="ghost" icon={Eraser} disabled={!left && !right} onClick={() => update(NO_DOCS)}>
              Clear
            </Button>
          </>
        }
      >
        <Button icon={ChevronUp} label="Previous difference" disabled={!changes.length} onClick={() => goTo(current < 0 ? -1 : current - 1)} />
        <Button icon={ChevronDown} label="Next difference" disabled={!changes.length} onClick={() => goTo(current + 1)} />
        {result && (
          <span role="status" className={cx("tabular-nums", changes.length ? "text-fg-muted" : "text-success")}>
            {!changes.length ? "Same text" : current < 0 ? `${changes.length} ${changes.length === 1 ? "difference" : "differences"}` : `${current + 1} of ${changes.length}`}
          </span>
        )}
        <ToolBarDivider />
        <Toggle on={only} onToggle={() => setOnly(!only)}>
          Only differences
        </Toggle>
        <Toggle on={listOpen} onToggle={() => setListOpen(!listOpen)} title="Show the list of differences">
          <ListTree size={14} className="mr-1.5" aria-hidden />
          List
        </Toggle>
        <Button icon={ArrowLeftRight} disabled={!left && !right} onClick={() => update({ left: right, right: left })}>
          Swap sides
        </Button>
        {!!result?.fields && (
          <span className="text-sm text-fg-faint" title="Placeholders such as ${name}, ……… and [x] match each other and are not counted as differences">
            {result.fields} {result.fields === 1 ? "placeholder" : "placeholders"} matched
          </span>
        )}
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      {(left?.tracked || right?.tracked) && <Notice tone="info">The Word file has tracked changes. They are compared as if accepted.</Notice>}

      <div className="flex-1 min-h-0 flex flex-col min-[1080px]:flex-row gap-3" {...dropProps}>
        <section
          className={cx(
            "flex-1 min-h-0 min-w-0 flex flex-col rounded-lg border bg-surface overflow-hidden shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
            dragging ? "border-accent ring-2 ring-accent-ring" : "border-line",
          )}
        >
          <div className="grid grid-cols-2 border-b border-line shrink-0">
            <SideHeader side="left" doc={left} onOpen={openInto("left")} />
            <SideHeader side="right" doc={right} onOpen={openInto("right")} />
          </div>
          <div ref={scroller} tabIndex={0} aria-label="Both documents" className="flex-1 min-h-0 overflow-y-auto outline-none">
            {!result ? (
              <EmptyState icon={FileDiff} title={left || right ? "Open the other file" : "Compare an HTML page with a Word file"}>
                Drop {left || right ? "it" : "both files"} here, or open {left || right ? "it" : "each one"} from the bar above. In Google Docs, choose File → Download → Microsoft Word (.docx).
              </EmptyState>
            ) : only && !changes.length ? (
              <EmptyState icon={FileDiff} title="Same text">
                Both files say the same thing.
              </EmptyState>
            ) : (
              <Rows rows={result.rows} only={only} currentRow={changes[current]?.row ?? -1} names={names} />
            )}
          </div>
        </section>
        {listOpen && changes.length > 0 && <ChangeList changes={changes} current={current} names={names} onPick={goTo} />}
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "html-word-diff",
  name: "HTML / Word Diff",
  category: "Diff",
  description: "Text of an HTML page against a Word or Google Docs file",
  icon: FileDiff,
  keywords: ["html", "word", "docx", "google docs", "contract", "compare", "diff", "document"],
  component: HtmlWordDiff,
};
