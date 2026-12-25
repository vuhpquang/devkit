import { describe, expect, it } from "vitest";
import { compare } from "./compare";
import { parseHtml } from "./html";
import { SAMPLE, isDocs, place } from "./docs";
import type { Doc } from "./model";

const P = (...ps: string[]) => parseHtml(ps.map((x) => `<p>${x}</p>`).join(""));
const cmp = (a: string[], b: string[]) => compare(P(...a), P(...b));
const kinds = (a: string, b: string) => cmp([a], [b]).changes.map((c) => c.kind);

describe("placeholders", () => {
  it.each([
    ["No: ${contract.no}/HD", "No: ………./HD"],
    ["day ${d} month ${m} year ${y} between", "day … month… year …….. between"],
    ["no. ${a} dated ${b} between", "no. [x] dated x between"],
    ["Name: {{ name }}", "Name: ______"],
    ["Name: ${name}", "Name: [•]"],
    ["Name: ${first} ${last}", "Name: …………"],
    ["Name: ${name}.", "Name: ……….."],
    ["No ${contractNo}", "No ${loanId}"],
  ])("%s = %s", (a, b) => {
    const r = cmp([a], [b]);
    expect(r.changes).toEqual([]);
    expect(r.fields).toBeGreaterThan(0);
  });

  it("reports one that faces nothing and marks the gap", () => {
    const r = cmp(["The fee is USD (in words: )."], ["The fee is ${fee} USD (in words: ${words})."]);
    expect(r.changes).toMatchObject([{ kind: "placeholder", before: "", after: "${fee} … ${words}" }]);
    expect(r.rows[0].left!.segs.filter((s) => s.kind === "blank").map((s) => s.other)).toEqual(["${fee}", "${words}"]);
  });

  it("reports one that faces real words, and [07] is text", () => {
    expect(kinds("Fee ${fee} USD", "Fee 100 USD")).toEqual(["edited"]);
    expect(kinds("at least 07 days", "at least [07] days")).toEqual(["edited"]);
  });

  it("an x between two placeholders stays text", () => {
    expect(kinds("count x ${fee} USD", "count x ${fee} USD")).toEqual([]);
  });
});

describe("text", () => {
  it("ignores whitespace, quotes, dashes and Unicode form", () => {
    expect(kinds("“A”  –  B điều".normalize("NFD"), '"A" - B điều')).toEqual([]);
  });

  it("marks only the words that differ, on both sides", () => {
    const r = cmp(["Arrives within 60 minutes"], ["Arrives within 45 minutes"]);
    expect(r.changes).toMatchObject([{ kind: "edited", before: "60", after: "45" }]);
    expect(r.rows[0].right!.segs.map((s) => [s.kind, s.text])).toEqual([["same", "Arrives within "], ["diff", "45"], ["same", " minutes"]]);
  });

  it("catches a case change and a doubled word", () => {
    expect(kinds("the Party agrees", "the party agrees")).toEqual(["edited"]);
    expect(kinds("in order to help", "in order to to help")).toEqual(["edited"]);
  });
});

describe("numbers", () => {
  it("automatic numbers are ignored, typed ones compared", () => {
    expect(compare(P("1. alpha beta"), parseHtml("<ul><li>alpha beta</li></ul>")).changes).toEqual([]);
    expect(kinds("1. alpha beta", "1) alpha beta")).toEqual([]);
    expect(cmp(["2. alpha beta"], ["3. alpha beta"]).changes).toMatchObject([{ kind: "edited", before: "2.", after: "3." }]);
  });
});

describe("alignment", () => {
  const shape = (a: string[], b: string[]) => cmp(a, b).rows.map((r) => `${r.left ? "L" : "-"}${r.right ? "R" : "-"}`);

  it("keeps rows level around a paragraph only one side has", () => {
    expect(shape(["one two three", "seven eight nine"], ["one two three", "four five six", "seven eight nine"])).toEqual(["LR", "-R", "LR"]);
  });

  it("pairs edited neighbours by likeness, not by position", () => {
    const r = cmp(["invoices are paid within ten days", "end"], ["spare parts are quoted apart", "invoices are paid within nine days", "end"]);
    expect(r.rows.map((x) => x.change)).toEqual(["right", "edited", null]);
  });

  it("pairs a run of edited paragraphs one to one, and a heading set in capitals", () => {
    const a = ["Article 1. Definitions", "Lender: a bank that signs the loan with Party A.", "Loan: money the bank lends to Party A.", "App: the software Party B runs."];
    const b = ["ARTICLE 1. DEFINITIONS", "Lender: a bank that signs the loan with the Customer.", "Loan: money the bank lends to the Customer.", "App: the software Harbour runs."];
    expect(cmp(a, b).rows.map((x) => x.change)).toEqual(["edited", "edited", "edited", "edited"]);
  });

  it("does not pair unrelated paragraphs", () => {
    expect(cmp(["cats sleep all day"], ["invoices are due soon"]).changes.map((c) => c.kind).sort()).toEqual(["left", "right"]);
  });

  it("every paragraph appears once, in order", () => {
    const a = Array.from({ length: 60 }, (_, i) => `clause ${i} says thing ${i * 7}`);
    const b = a.filter((_, i) => i % 9).map((t, i) => (i % 5 ? t : `${t} and more`));
    const r = compare(P(...a), P(...b));
    const texts = (side: "left" | "right") => r.rows.flatMap((x) => (x[side] ? [x[side]!.segs.map((s) => s.text).join("")] : []));
    expect(texts("left")).toEqual(a);
    expect(texts("right")).toEqual(b);
  });
});

it("the sample shows each kind of difference under its heading", () => {
  const r = compare(SAMPLE.left!.blocks, SAMPLE.right!.blocks);
  expect(r.changes.map((c) => c.kind)).toEqual(["edited", "placeholder", "right", "left"]);
  expect(r.changes[0].where).toBe("1. SCOPE · 2.");
  expect(r.fields).toBe(2);
});

describe("place", () => {
  const d = (kind: Doc["kind"], name: string): Doc => ({ kind, name, blocks: [], tracked: false, path: null });
  const none = { left: null, right: null };
  it("puts files on the side they belong", () => {
    const [h, h2, w] = [d("html", "h"), d("html", "h2"), d("docx", "w")];
    expect(place(none, [w, h])).toEqual({ left: h, right: w });
    expect(place(none, [w])).toEqual({ left: null, right: w });
    expect(place({ left: h, right: w }, [h2])).toEqual({ left: h2, right: w });
    expect(place({ left: w, right: h }, [h2])).toEqual({ left: w, right: h2 });
    expect(place({ left: h, right: null }, [w])).toEqual({ left: h, right: w });
  });
  it("validates saved documents", () => {
    expect(isDocs(SAMPLE)).toBe(true);
    expect(isDocs({ left: { name: "x" }, right: null })).toBe(false);
    expect(isDocs(null)).toBe(false);
  });
});
