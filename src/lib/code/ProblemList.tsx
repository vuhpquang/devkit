import { CheckCircle2 } from "lucide-react";
import { EmptyState, cx } from "../ui";
import type { Problem } from "./engine";

/** Problems of the code above it; choosing one jumps there. `ruleLink` makes rule names open their documentation. */
export function ProblemList({ problems, clean, onPick, onRule }: { problems: Problem[]; clean: string; onPick: (p: Problem) => void; onRule?: (rule: string) => void }) {
  if (!problems.length) return <EmptyState icon={CheckCircle2} title={clean} className="!p-3" />;
  return (
    <ul className="h-full overflow-auto divide-y divide-line">
      {problems.map((p, i) => (
        <li key={i} className="flex items-baseline gap-2 px-3 py-1.5 hover:bg-surface-2">
          <button type="button" onClick={() => onPick(p)} className="flex-1 min-w-0 flex items-baseline gap-2.5 text-left outline-none rounded-sm focus-visible:ring-2 focus-visible:ring-accent-ring">
            <span className="shrink-0 w-12 font-mono text-sm text-fg-faint tabular-nums">
              {p.line}:{p.column}
            </span>
            <span className={cx("shrink-0 text-sm font-semibold", p.severity === "error" ? "text-danger" : "text-accent-text")}>{p.severity === "error" ? "Error" : "Warning"}</span>
            <span className="min-w-0 text-fg whitespace-pre-wrap break-words">{p.message}</span>
          </button>
          {onRule && p.rule !== "syntax" ? (
            <button type="button" title="Open the rule's documentation" onClick={() => onRule(p.rule)} className="shrink-0 max-w-[45%] truncate font-mono text-sm text-accent-text hover:underline outline-none rounded-sm focus-visible:ring-2 focus-visible:ring-accent-ring">
              {p.rule}
            </button>
          ) : (
            <span className="shrink-0 font-mono text-sm text-fg-faint">{p.rule}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function problemCount(problems: Problem[]): string {
  const errors = problems.filter((p) => p.severity === "error").length;
  const warnings = problems.length - errors;
  const n = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;
  return [errors && n(errors, "error"), warnings && n(warnings, "warning")].filter(Boolean).join(" · ");
}
