import { parseHtml } from "./html";
import type { Doc } from "./model";

export interface Docs {
  left: Doc | null;
  right: Doc | null;
}
export const NO_DOCS: Docs = { left: null, right: null };

const isDoc = (v: unknown): boolean => {
  if (v === null) return true;
  const d = v as Partial<Doc> | undefined;
  return (
    typeof d === "object" && typeof d.name === "string" && (d.kind === "html" || d.kind === "docx") && Array.isArray(d.blocks) &&
    d.blocks.every((b) => typeof b?.text === "string" && typeof b.marker === "string" && Array.isArray(b.bold))
  );
};
export const isDocs = (v: unknown): boolean => !!v && typeof v === "object" && "left" in v && "right" in v && isDoc(v.left) && isDoc(v.right);

/** Puts dropped files where they belong: a pair as HTML | Word, one file on the free side or over its own kind. */
export function place(docs: Docs, dropped: Doc[]): Docs {
  const [a, b] = dropped;
  if (!a) return docs;
  if (b) return a.kind === "docx" && b.kind === "html" ? { left: b, right: a } : { left: a, right: b };
  if (docs.left?.kind === a.kind && docs.right?.kind !== a.kind) return { ...docs, left: a };
  if (docs.right?.kind === a.kind && docs.left?.kind !== a.kind) return { ...docs, right: a };
  if (!docs.left && !docs.right) return a.kind === "html" ? { ...docs, left: a } : { ...docs, right: a };
  return docs.left ? { ...docs, right: a } : { ...docs, left: a };
}

const page = (body: string) => parseHtml(`<body>${body}</body>`);
const li = (items: string[]) => `<ol>${items.map((i) => `<li>${i}</li>`).join("")}</ol>`;

export const SAMPLE: Docs = {
  left: {
    name: "lift-service.html",
    kind: "html",
    path: null,
    tracked: false,
    blocks: page(
      `<h1 class="center">LIFT MAINTENANCE AGREEMENT</h1><p>Signed on \${contract.date} between \${customer.name} and Harbour Lifts.</p>
       <h2>1. SCOPE</h2><p>1. The lift is inspected, greased and adjusted once a month.</p><p>2. A technician arrives within 60 minutes of an emergency call.</p>
       <h2>2. FEES</h2><p>1. The monthly fee is  USD, tax included.</p><p>2. Invoices are paid within 10 days.</p>
       <h2>3. TERMINATION</h2><p>1. Either party may end this agreement with 30 days' written notice.</p><p>2. Fees already paid are never refunded.</p>`,
    ),
  },
  right: {
    name: "Lift service - round 3.docx",
    kind: "docx",
    path: null,
    tracked: false,
    blocks: page(
      `<h1 class="center">LIFT MAINTENANCE AGREEMENT</h1><p>Signed on ……… between ………… and Harbour Lifts.</p>
       <h2>1. SCOPE</h2>${li(["The lift is inspected, greased and adjusted once a month.", "A technician arrives within 45 minutes of an emergency call."])}
       <h2>2. FEES</h2>${li(["The monthly fee is ${monthlyFee} USD, tax included.", "Invoices are paid within 10 days.", "Spare parts are quoted separately and fitted after written approval."])}
       <h2>3. TERMINATION</h2>${li(["Either party may end this agreement with 30 days’ written notice."])}`,
    ),
  },
};
