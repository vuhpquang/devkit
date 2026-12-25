import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { decodeHtml, parseHtml } from "./html";
import { parseDocx } from "./docx";
import { formatNumber } from "./model";

const lines = (blocks: { marker: string; text: string }[]) => blocks.map((b) => `${b.marker} ${b.text}`.trim());

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"';
function docx(body: string, extra: Record<string, string> = {}) {
  const files: Record<string, Uint8Array> = { "word/document.xml": strToU8(`<w:document ${W}><w:body>${body}</w:body></w:document>`) };
  for (const [k, v] of Object.entries(extra)) files[`word/${k}.xml`] = strToU8(v);
  return zipSync(files);
}
const p = (text: string, pPr = "") => `<w:p><w:pPr>${pPr}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const num = (id: number, lvl = 0) => `<w:numPr><w:ilvl w:val="${lvl}"/><w:numId w:val="${id}"/></w:numPr>`;
const NUMBERING = `<w:numbering ${W}>
  <w:abstractNum w:abstractNumId="0">
    <w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl>
    <w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%1.%2)"/></w:lvl>
  </w:abstractNum>
  <w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="\uf0b7"/></w:lvl></w:abstractNum>
  <w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
  <w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>
  <w:num w:numId="3"><w:abstractNumId w:val="0"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>
</w:numbering>`;

describe("parseHtml", () => {
  it("reads paragraphs, collapsing whitespace and skipping what isn't shown", () => {
    const b = parseHtml(`<head><title>T</title><style>p{}</style></head><body><h1 class="center">Title</h1><p>One
      <b>two</b>&nbsp; three</p><p hidden>no</p><div style="display:none">no</div><script>no()</script><p> </p><div>a<br>b<p>c</p>d</div></body>`);
    expect(lines(b)).toEqual(["Title", "One two three", "a", "b", "c", "d"]);
    expect(b[0]).toMatchObject({ heading: true, center: true });
    expect(b[1].bold).toEqual([[4, 7]]);
  });

  it("splits typed numbers off and counts lists", () => {
    const b = parseHtml(`<p>2. <b>Term:</b> x</p><p>(a) y</p><ol start="3"><li>c</li><li>d<ul><li>e</li></ul></li></ol><p>10 days</p>`);
    expect(lines(b)).toEqual(["2. Term: x", "(a) y", "3. c", "4. d", "• e", "10 days"]);
    expect(b.map((x) => x.auto)).toEqual([false, false, true, true, true, false]);
    expect(b[0].bold).toEqual([[0, 5]]);
  });

  it("keeps table cells apart", () => {
    expect(lines(parseHtml("<table><tr><td>A</td><td>B</td></tr></table>"))).toEqual(["A", "B"]);
  });

  it("decodes the declared charset", () => {
    expect(decodeHtml(new Uint8Array([...strToU8('<meta charset="windows-1252">'), 0xe9]))).toContain("é");
    expect(decodeHtml(strToU8("Điều"))).toBe("Điều");
  });
});

describe("parseDocx", () => {
  it("numbers lists like Word: shared counts, sub levels, restarts, bullets", () => {
    const { blocks } = parseDocx(
      docx(p("a", num(1)) + p("a1", num(1, 1)) + p("a2", num(1, 1)) + p("plain") + p("b", num(1)) + p("b1", num(1, 1)) + p("dot", num(2)) + p("again", num(3)), { numbering: NUMBERING }),
    );
    expect(lines(blocks)).toEqual(["1. a", "1.a) a1", "1.b) a2", "plain", "2. b", "2.a) b1", "• dot", "1. again"]);
  });

  it("joins runs, reads tables, tabs and line breaks", () => {
    const { blocks, tracked } = parseDocx(
      docx(`<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Hel</w:t></w:r><w:r><w:t>lo</w:t><w:tab/><w:t>you</w:t><w:br/><w:t>next</w:t></w:r></w:p>
        <w:tbl><w:tr><w:tc>${p("c1")}</w:tc><w:tc>${p("c2")}</w:tc></w:tr></w:tbl>`),
    );
    expect(lines(blocks)).toEqual(["Hello you", "next", "c1", "c2"]);
    expect(blocks[0].bold).toEqual([[0, 3]]);
    expect(tracked).toBe(false);
  });

  it("reads tracked changes as accepted and a text box once", () => {
    const box = `<w:p><w:r><mc:AlternateContent><mc:Choice><w:txbxContent>${p("box")}</w:txbxContent></mc:Choice><mc:Fallback><w:txbxContent>${p("box")}</w:txbxContent></mc:Fallback></mc:AlternateContent></w:r></w:p>`;
    const r = parseDocx(docx(`<w:p><w:del><w:r><w:delText>old</w:delText></w:r></w:del><w:ins><w:r><w:t>new</w:t></w:r></w:ins></w:p>${box}`));
    expect(lines(r.blocks)).toEqual(["new", "box"]);
    expect(r.tracked).toBe(true);
  });

  it("takes headings, centring and numbers from styles", () => {
    const styles = `<w:styles ${W}><w:style w:type="paragraph" w:styleId="H"><w:name w:val="heading 1"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>
      <w:style w:type="paragraph" w:styleId="H2"><w:basedOn w:val="H"/><w:pPr>${num(1)}</w:pPr></w:style></w:styles>`;
    const { blocks } = parseDocx(docx(p("T", '<w:pStyle w:val="H2"/>'), { styles, numbering: NUMBERING }));
    expect(blocks[0]).toMatchObject({ marker: "1.", heading: true, center: true });
  });

  it("says what to do with a file that isn't .docx", () => {
    expect(() => parseDocx(strToU8("hello"))).toThrow(/Save it as \.docx/);
    expect(() => parseDocx(zipSync({ "a.txt": strToU8("x") }))).toThrow(/Save it as \.docx/);
  });
});

it("formats list numbers", () => {
  expect([formatNumber(27, "lowerLetter"), formatNumber(2, "upperLetter"), formatNumber(14, "lowerRoman"), formatNumber(3, "decimalZero")]).toEqual(["aa", "B", "xiv", "03"]);
});
