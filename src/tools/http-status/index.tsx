import { useMemo } from "react";
import { Search, Signpost } from "lucide-react";
import type { ToolDef } from "../types";
import { Badge, CopyButton, EmptyState, Panel, TextInput, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { CLASSES, findStatus } from "./data";

const TONE: Record<number, string> = { 1: "text-fg-muted", 2: "text-success", 3: "text-info", 4: "text-accent-text", 5: "text-danger" };

function HttpStatus() {
  const [q, setQ] = useSaved("query", "");
  const found = useMemo(() => findStatus(q), [q]);
  const groups = [1, 2, 3, 4, 5].map((c) => ({ c, list: found.filter((s) => Math.floor(s.code / 100) === c) })).filter((g) => g.list.length);
  return (
    <ToolPage>
      <ToolBar>
        <TextInput aria-label="Search" icon={Search} value={q} onChange={(e) => setQ(e.target.value)} placeholder="404, 5xx, timeout, rate limit…" className="flex-1" autoFocus />
      </ToolBar>
      <div className="flex-1 min-h-0 overflow-auto flex flex-col gap-3">
        {groups.map(({ c, list }) => (
          <Panel key={c} title={`${c}xx`} meta={CLASSES[c]} className="shrink-0">
            <ul className="divide-y divide-line">
              {list.map((s) => (
                <li key={s.code} className="group flex items-start gap-3 px-3 py-2">
                  <span className={cx("w-10 shrink-0 font-mono font-semibold tabular-nums", TONE[c])}>{s.code}</span>
                  <div className="min-w-0 flex-1 selectable">
                    <div className="font-medium flex items-center gap-2 flex-wrap">
                      {s.name}
                      {s.unofficial && <Badge>{s.unofficial}</Badge>}
                    </div>
                    <div className="text-fg-muted">{s.text}</div>
                  </div>
                  <span className="opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                    <CopyButton text={`${s.code} ${s.name}`} />
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
        {!found.length && <EmptyState icon={Signpost} title={`No status matches “${q}”`} />}
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "http-status",
  name: "HTTP Status Codes",
  category: "Network",
  description: "What each status code means, searchable",
  icon: Signpost,
  keywords: ["http", "status", "code", "404", "500", "502", "error", "response"],
  component: HttpStatus,
};
