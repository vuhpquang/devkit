import type { Database, SqlValue } from "sql.js";
import { csvField, detectType, parseCsv, type Delimiter } from "../json-csv/logic";

/** More rows than this are counted, not drawn. */
export const MAX_ROWS = 1000;

export interface TableInfo {
  name: string;
  view: boolean;
  rows: number;
  columns: { name: string; type: string; pk: boolean }[];
}
export interface ResultSet {
  columns: string[];
  rows: SqlValue[][];
  /** All rows, also the ones past MAX_ROWS. */
  total: number;
}
export interface RunResult {
  sets: ResultSet[];
  changed: number;
  ms: number;
}

export const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;

export function schema(db: Database): TableInfo[] {
  const list = db.exec("SELECT name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name")[0]?.values ?? [];
  return list.map(([name, type]) => {
    const n = String(name);
    const columns = (db.exec(`PRAGMA table_info(${ident(n)})`)[0]?.values ?? []).map((c) => ({ name: String(c[1]), type: String(c[2] ?? ""), pk: Number(c[5]) > 0 }));
    let rows = 0;
    try {
      rows = Number(db.exec(`SELECT count(*) FROM ${ident(n)}`)[0].values[0][0]);
    } catch {
      /* a view on something that's gone */
    }
    return { name: n, view: type === "view", rows, columns };
  });
}

/** Runs every statement; keeps one result per SELECT, the ones without rows too (their columns still say something). */
export function runSql(db: Database, sql: string): RunResult {
  const start = performance.now();
  const before = Number(db.exec("SELECT total_changes()")[0].values[0][0]);
  const sets: ResultSet[] = [];
  for (const st of db.iterateStatements(sql)) {
    const columns = st.getColumnNames();
    if (!columns.length) {
      st.step();
      continue;
    }
    const rows: SqlValue[][] = [];
    let total = 0;
    while (st.step()) {
      if (total++ < MAX_ROWS) rows.push(st.get());
    }
    sets.push({ columns, rows, total });
  }
  const changed = Number(db.exec("SELECT total_changes()")[0].values[0][0]) - before;
  return { sets, changed, ms: performance.now() - start };
}

export const cellText = (v: SqlValue): string => (v === null ? "NULL" : v instanceof Uint8Array ? `BLOB · ${v.length} bytes` : String(v));

export const resultCsv = (r: ResultSet): string => [r.columns, ...r.rows.map((row) => row.map((v) => (v === null ? "" : cellText(v))))].map((l) => l.map((c) => csvField(c)).join(",")).join("\n") + "\n";

/** "2026 sales-report.csv" → "sales_report" */
export function tableName(file: string, taken: string[]): string {
  const base = file.replace(/\.[^.]+$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^[_\d]+|_+$/g, "") || "data";
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base}_${i}`;
  return name;
}

const guessDelimiter = (text: string): Delimiter => {
  const line = text.split("\n", 1)[0];
  const n = (d: string) => line.split(d).length;
  return n("\t") > n(",") && n("\t") >= n(";") ? "\t" : n(";") > n(",") ? ";" : ",";
};

/** Adds a CSV file as a table: the first row names the columns, numbers become numbers, empty cells NULL. */
export function importCsv(db: Database, file: string, text: string): string {
  const [head, ...rows] = parseCsv(text.replace(/^\uFEFF/, ""), guessDelimiter(text)).filter((r) => r.some((c) => c !== ""));
  if (!head) throw new Error("This CSV file is empty.");
  const names: string[] = [];
  head.forEach((h, i) => {
    let n = h.trim() || `column_${i + 1}`;
    while (names.some((x) => x.toLowerCase() === n.toLowerCase())) n += "_2";
    names.push(n);
  });
  const table = tableName(file, schema(db).map((t) => t.name));
  db.run("BEGIN");
  try {
    db.run(`CREATE TABLE ${ident(table)} (${names.map(ident).join(", ")})`);
    const st = db.prepare(`INSERT INTO ${ident(table)} VALUES (${names.map(() => "?").join(",")})`);
    for (const r of rows) {
      st.run(
        names.map((_, i) => {
          const c = r[i] ?? "";
          if (c === "") return null;
          const v = detectType(c);
          // 0012 and long ids stay text.
          return typeof v === "number" && String(v) === c.trim() ? v : c;
        }),
      );
    }
    st.free();
    db.run("COMMIT");
  } catch (e) {
    db.run("ROLLBACK");
    throw e;
  }
  return table;
}

export const SAMPLE_DB = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER REFERENCES customers(id), total REAL, created_at TEXT);
INSERT INTO customers (name, city) VALUES ('Lan', 'Đà Nẵng'), ('Minh', 'Hà Nội'), ('Thảo', 'Huế'), ('Khoa', 'Hà Nội');
INSERT INTO orders (customer_id, total, created_at) VALUES
  (1, 120.5, '2026-11-02'), (1, 80, '2026-11-19'), (2, 45.9, '2026-11-20'), (3, 210, '2026-12-01'), (2, 19, '2026-12-07'), (1, 64.25, '2026-12-11');
`;
export const SAMPLE_SQL = `SELECT c.name, c.city, count(o.id) AS orders, coalesce(sum(o.total), 0) AS spent
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id
ORDER BY spent DESC;
`;
