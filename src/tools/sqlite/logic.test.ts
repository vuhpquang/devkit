import { beforeAll, describe, expect, it } from "vitest";
import initSqlJs, { type SqlJsStatic } from "sql.js";
import { importCsv, resultCsv, runSql, SAMPLE_DB, SAMPLE_SQL, schema, tableName } from "./logic";

let SQL: SqlJsStatic;
beforeAll(async () => {
  SQL = await initSqlJs({ locateFile: (f) => `node_modules/sql.js/dist/${f}` });
});

describe("sqlite", () => {
  it("lists tables and runs the sample", () => {
    const db = new SQL.Database();
    expect(runSql(db, SAMPLE_DB).changed).toBe(10);
    expect(schema(db).map((t) => [t.name, t.rows, t.columns.length])).toEqual([["customers", 4, 3], ["orders", 6, 4]]);
    const r = runSql(db, `${SAMPLE_SQL}; SELECT 1 AS x WHERE 0`);
    expect(r.sets[0].rows[0]).toEqual(["Lan", "Đà Nẵng", 3, 264.75]);
    expect(r.sets[1]).toEqual({ columns: ["x"], rows: [], total: 0 });
    expect(r.changed).toBe(0);
  });
  it("stops drawing at 1,000 rows but counts all", () => {
    const r = runSql(new SQL.Database(), "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i<1500) SELECT i FROM n");
    expect([r.sets[0].rows.length, r.sets[0].total]).toEqual([1000, 1500]);
  });
  it("imports CSV with quotes, empty cells, ids and repeated headers", () => {
    const db = new SQL.Database();
    expect(importCsv(db, "Đơn hàng 2026.csv", '\uFEFFid;name;name\n007;"a;b";1.5\n8;;x\n')).toBe("don_hang_2026");
    expect(runSql(db, "SELECT * FROM don_hang_2026").sets[0]).toEqual({ columns: ["id", "name", "name_2"], rows: [["007", "a;b", 1.5], [8, null, "x"]], total: 2 });
    expect(tableName("don hang 2026.csv", ["don_hang_2026"])).toBe("don_hang_2026_2");
  });
  it("exports CSV", () => {
    expect(resultCsv({ columns: ["a", "b"], rows: [["x,y", null]], total: 1 })).toBe('a,b\n"x,y",\n');
  });
});
