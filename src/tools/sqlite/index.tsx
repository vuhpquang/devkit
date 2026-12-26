import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { DatabaseZap, FileText, FolderOpen, Play, Save, Table2 } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, EmptyState, Notice, Panel, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { decodeText, openFile, saveBytes, useFileDrop, type OpenedFile } from "../../lib/files";
import { shortcut } from "../../lib/platform";
import type { Database } from "../../lib/heavy/sqlite.heavy";
import { MAX_ROWS, SAMPLE_DB, SAMPLE_SQL, cellText, ident, importCsv, resultCsv, runSql, schema, type ResultSet, type RunResult, type TableInfo } from "./logic";

const loadEngine = () => import("../../lib/heavy/sqlite.heavy");

function SqlitePlayground() {
  const [sql, setSql] = useSaved("sql", "");
  const db = useRef<Database | null>(null);
  const [name, setName] = useState("");
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => db.current?.close(), []);

  const ensure = useCallback(async () => {
    if (!db.current) {
      db.current = await (await loadEngine()).openDatabase();
      setName("New database");
    }
    return db.current;
  }, []);

  const run = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      try {
        const d = await ensure();
        try {
          setResult(runSql(d, text));
          setError(null);
        } finally {
          setTables(schema(d));
        }
      } catch (e) {
        setError((e as Error).message ?? String(e));
        setResult(null);
      }
    },
    [ensure],
  );

  const load = async (f: OpenedFile) => {
    try {
      if (/\.(csv|tsv|txt)$/i.test(f.name)) {
        const d = await ensure();
        const t = importCsv(d, f.name, decodeText(f.bytes));
        setTables(schema(d));
        const q = `SELECT * FROM ${ident(t)} LIMIT 100;`;
        setSql(q);
        setResult(runSql(d, q));
      } else {
        const next = await (await loadEngine()).openDatabase(f.bytes);
        db.current?.close();
        db.current = next;
        setName(f.name);
        setTables(schema(next));
        setResult(null);
      }
      setError(null);
    } catch (e) {
      setError(/not a database/.test(String(e)) ? `${f.name} isn't a SQLite database or a CSV file.` : `Couldn't open ${f.name}: ${(e as Error).message ?? e}`);
    }
  };
  const { dragging, dropProps } = useFileDrop((f) => void load(f), setError);

  const sample = async () => {
    try {
      const next = await (await loadEngine()).openDatabase();
      next.exec(SAMPLE_DB);
      db.current?.close();
      db.current = next;
      setName("Sample shop");
      setSql(SAMPLE_SQL);
      await run(SAMPLE_SQL);
    } catch (e) {
      setError((e as Error).message ?? String(e));
    }
  };

  const save = async () => {
    if (!db.current) return;
    try {
      await saveBytes(/\.(sqlite3?|db)$/i.test(name) ? name : "database.sqlite", db.current.export(), "application/vnd.sqlite3");
    } catch (e) {
      setError(`Couldn't save: ${(e as Error).message ?? e}`);
    }
  };

  const latest = useRef({ run, sql });
  latest.current = { run, sql };
  const extensions = useMemo(() => Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (void latest.current.run(latest.current.sql), true), preventDefault: true }])), []);

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" icon={FileText} onClick={() => void sample()}>
              Sample
            </Button>
            <Button size="sm" variant="ghost" icon={Save} disabled={!name} onClick={() => void save()}>
              Save…
            </Button>
          </>
        }
      >
        <Button icon={FolderOpen} onClick={() => void openFile("SQLite or CSV", ["sqlite", "sqlite3", "db", "db3", "csv", "tsv"]).then((f) => f && load(f), (e) => setError(String(e.message ?? e)))}>
          Open…
        </Button>
        <Button variant="primary" icon={Play} kbd="⌘↵" disabled={!sql.trim()} onClick={() => void run(sql)}>
          Run
        </Button>
        <span className="text-sm text-fg-faint">Works on a copy in memory. Your file changes only if you save over it.</span>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div {...dropProps} className={cx("flex-1 min-h-0 grid gap-3 rounded-lg grid-cols-1 min-[720px]:grid-cols-[220px_1fr] max-[719px]:grid-rows-[minmax(120px,0.6fr)_minmax(0,2fr)]", dragging && "ring-2 ring-accent")}>
        <Panel title={name || "Tables"} icon={DatabaseZap} bodyClassName="overflow-auto">
          {tables.length ? (
            <ul className="p-1.5">
              {tables.map((t) => (
                <li key={t.name}>
                  <button
                    type="button"
                    title="Show the first 100 rows"
                    onClick={() => {
                      const q = `SELECT * FROM ${ident(t.name)} LIMIT 100;`;
                      setSql(q);
                      void run(q);
                    }}
                    className="w-full flex items-center gap-2 h-7 px-2 rounded-sm text-left hover:bg-surface-3 outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                  >
                    <Table2 size={13} className="text-fg-faint shrink-0" aria-hidden />
                    <span className="font-medium truncate">{t.name}</span>
                    <span className="ml-auto text-sm text-fg-faint tabular-nums">{t.view ? "view" : t.rows.toLocaleString()}</span>
                  </button>
                  <ul className="pl-7 pb-1.5 max-[719px]:hidden">
                    {t.columns.map((c) => (
                      <li key={c.name} className="flex gap-2 text-sm font-mono">
                        <span className={cx("truncate", c.pk ? "text-accent-text" : "text-fg-muted")}>{c.name}</span>
                        <span className="text-fg-faint">{c.type.toLowerCase()}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={DatabaseZap} title="No tables yet" className="!p-4">
              Open a database or a CSV file, or drop one here.
            </EmptyState>
          )}
        </Panel>
        <div className="min-h-0 min-w-0 grid gap-3 grid-rows-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <EditorPane title="SQL" value={sql} onChange={setSql} lang="sql" placeholder="SELECT * FROM …" autoFocus extensions={extensions} />
          <div className="min-h-0 flex flex-col gap-3 overflow-auto">
            {result?.sets.map((s, i) => <Result key={i} set={s} single={result.sets.length === 1} ms={result.ms} onError={setError} />)}
            {(!result || !result.sets.length) && (
              <Panel title="Result" className="flex-1">
                <EmptyState icon={Table2} title={result ? `Done. ${result.changed.toLocaleString()} ${result.changed === 1 ? "row" : "rows"} changed` : "Run a query to see rows"}>
                  {!result && shortcut("⌘↵ runs it.")}
                </EmptyState>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </ToolPage>
  );
}

function Result({ set, single, ms, onError }: { set: ResultSet; single: boolean; ms: number; onError: (m: string) => void }) {
  return (
    <Panel
      title="Result"
      meta={`${set.total.toLocaleString()} ${set.total === 1 ? "row" : "rows"}${set.total > MAX_ROWS ? ` · first ${MAX_ROWS.toLocaleString()} shown` : ""}${single ? ` · ${ms < 10 ? ms.toFixed(1) : Math.round(ms)} ms` : ""}`}
      className={single ? "flex-1" : "shrink-0 h-64"}
      bodyClassName="overflow-auto"
      actions={
        <Button size="sm" variant="ghost" icon={Save} label="Save the rows shown as CSV" disabled={!set.rows.length} onClick={() => saveBytes("result.csv", resultCsv(set), "text/csv").catch((e) => onError(`Couldn't save: ${e.message ?? e}`))}>
          CSV…
        </Button>
      }
    >
      <table className="min-w-full font-mono text-[12.5px] selectable">
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            {set.columns.map((c, i) => (
              <th key={i} className="px-3 py-1.5 text-left font-semibold text-fg-muted whitespace-nowrap border-b border-line">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {set.rows.map((r, i) => (
            <tr key={i} className="hover:bg-surface-2">
              {r.map((v, j) => (
                <td key={j} title={cellText(v)} className={cx("px-3 py-1 max-w-96 truncate border-b border-line", typeof v === "number" && "text-right tabular-nums", v === null && "text-fg-faint")}>
                  {cellText(v)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export const tool: ToolDef = {
  id: "sqlite",
  name: "SQLite Playground",
  category: "Playgrounds",
  description: "Open a SQLite or CSV file and query it with SQL",
  icon: DatabaseZap,
  keywords: ["sqlite", "sql", "database", "db", "csv", "query", "table"],
  component: SqlitePlayground,
};
