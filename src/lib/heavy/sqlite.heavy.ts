import initSqlJs, { type Database, type SqlValue } from "sql.js";
import wasm from "sql.js/dist/sql-wasm.wasm?url";

export type { Database, SqlValue };

let sql: ReturnType<typeof initSqlJs> | null = null;

/** A SQLite database in memory: from a file's bytes, or empty. */
export async function openDatabase(bytes?: Uint8Array): Promise<Database> {
  sql ??= initSqlJs({ locateFile: () => wasm });
  const SQL = await sql.catch((e) => {
    sql = null;
    throw e;
  });
  const db = new SQL.Database(bytes);
  db.exec("PRAGMA foreign_keys = ON; SELECT count(*) FROM sqlite_master");
  return db;
}
