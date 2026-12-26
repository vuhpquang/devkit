import { useEffect, useMemo, useRef, useState } from "react";
import { autocompletion, completionKeymap, type CompletionContext } from "@codemirror/autocomplete";
import { Prec } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { FileText, ShieldAlert, WandSparkles } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, EditorPane, Notice, Panel, Segmented, Select, Toggle, ToolBar, ToolPage } from "../../lib/ui";
import { useSaved } from "../../lib/saved";
import { useHandoffText } from "../../lib/toolActive";
import { useAsync } from "../../lib/useAsync";
import { callCode } from "../../lib/code/client";
import type { Preset, RuleInfo } from "../../lib/code/engine";
import { goTo, showProblems } from "../../lib/code/diagnostics";
import { ProblemList, problemCount } from "../../lib/code/ProblemList";
import { openExternal } from "../../lib/openExternal";
import { PRESETS, SAMPLE, SAMPLE_RULES, parseRules, ruleUrl } from "./logic";

type Side = "rules" | "ast";

let ruleList: Promise<RuleInfo[]> | null = null;

/** Offers rule names inside the quotes of a key. */
async function completeRule(ctx: CompletionContext) {
  const word = ctx.matchBefore(/["']?[@\w/-]*/);
  if (!word || (word.from === word.to && !ctx.explicit)) return null;
  const before = ctx.state.sliceDoc(ctx.state.doc.lineAt(ctx.pos).from, word.from);
  if (/:\s*\[?\s*$/.test(before)) return { from: word.from, options: ["off", "warn", "error"].map((v) => ({ label: `"${v}"` })) };
  ruleList ??= callCode("rules").catch((e) => ((ruleList = null), Promise.reject(e)));
  const rules = await ruleList.catch(() => []);
  const quoted = /^["']/.test(ctx.state.sliceDoc(word.from, word.from + 1));
  return {
    from: word.from + (quoted ? 1 : 0),
    options: rules.map((r) => ({ label: r.id, info: r.description, detail: [r.fixable && "fix", r.typed && "types"].filter(Boolean).join(" · "), apply: quoted ? r.id : `"${r.id}": ` })),
    validFor: /^[@\w/-]*$/,
  };
}

const ruleExtensions = [autocompletion({ override: [completeRule] }), Prec.high(keymap.of(completionKeymap))];

function EslintPlayground() {
  const handoff = useHandoffText();
  const [code, setCode] = useSaved("code", SAMPLE, { prefer: handoff?.text });
  const [rulesText, setRulesText] = useSaved("rules", SAMPLE_RULES);
  const [preset, setPreset] = useSaved<Preset>("preset", "recommended", { valid: (v) => PRESETS.some((p) => p.value === v) });
  const [typed, setTyped] = useSaved("typed", true);
  const [tsx, setTsx] = useSaved("tsx", false);
  const [side, setSide] = useSaved<Side>("side", "rules", { valid: (v) => v === "rules" || v === "ast" });
  const editor = useRef<EditorView | null>(null);
  const [ready, setReady] = useState(false);

  const rules = useMemo(() => parseRules(rulesText), [rulesText]);
  const lint = useAsync(
    () => ("error" in rules ? null : callCode("lint", code, preset, rules.rules, typed, tsx).then((r) => ({ ...r, code }))),
    [code, rules, preset, typed, tsx],
    350,
  );
  const ast = useAsync(() => (side === "ast" ? callCode("ast", code, tsx) : null), [side, code, tsx], 350);
  const problems = lint.value?.problems ?? [];
  useEffect(() => showProblems(editor.current, lint.value?.problems ?? []), [lint.value, ready]);

  const error = "error" in rules ? rules.error : (lint.value?.configError ?? lint.error);
  const fixable = problems.filter((p) => p.fixable).length;
  const canFix = !!lint.value && lint.value.code === code && lint.value.fixed !== code;

  return (
    <ToolPage>
      <ToolBar
        end={
          <Button
            size="sm"
            variant="ghost"
            icon={FileText}
            onClick={() => {
              setCode(SAMPLE);
              setRulesText(SAMPLE_RULES);
            }}
          >
            Sample
          </Button>
        }
      >
        <Select aria-label="Preset" value={preset} onChange={(e) => setPreset(e.target.value as Preset)} title={PRESETS.find((p) => p.value === preset)!.hint} className="w-40">
          {PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </Select>
        <Toggle on={typed} onToggle={() => setTyped((v) => !v)} title="Also run the rules that need type information">
          Type-aware
        </Toggle>
        <Toggle on={tsx} onToggle={() => setTsx((v) => !v)} title="Read the code as a .tsx file">
          TSX
        </Toggle>
        <Button variant="primary" icon={WandSparkles} disabled={!canFix} label="Apply every automatic fix" onClick={() => setCode(lint.value!.fixed)}>
          {fixable ? `Fix all (${fixable})` : "Fix all"}
        </Button>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      <div className="flex-1 min-h-0 grid gap-3 grid-cols-1 min-[720px]:grid-cols-[1.5fr_1fr] max-[719px]:auto-rows-[minmax(260px,1fr)] max-[719px]:overflow-auto">
        <div className="min-h-0 grid gap-3 grid-rows-[minmax(0,1.7fr)_minmax(0,1fr)] max-[719px]:contents">
          <EditorPane
            title="Code"
            value={code}
            onChange={setCode}
            lang="typescript"
            autoFocus
            onReady={(v) => {
              editor.current = v;
              setReady(true);
            }}
          />
          <Panel title="Problems" icon={ShieldAlert} meta={lint.busy && !lint.value ? "Loading ESLint…" : problemCount(problems)}>
            {lint.value && !error ? (
              <ProblemList problems={problems} clean="No problems" onPick={(p) => goTo(editor.current, p)} onRule={(r) => void openExternal(ruleUrl(r))} />
            ) : null}
          </Panel>
        </div>
        <div className="min-h-0 flex flex-col gap-2">
          <Segmented<Side>
            label="Side pane"
            size="sm"
            value={side}
            onChange={setSide}
            options={[
              { value: "rules", label: "Rules" },
              { value: "ast", label: "Syntax tree" },
            ]}
          />
          {side === "rules" ? (
            <EditorPane title="Your rules" value={rulesText} onChange={setRulesText} lang="javascript" extensions={ruleExtensions} placeholder='{ "no-var": "error" }' className="flex-1" />
          ) : (
            <EditorPane title="Syntax tree" value={ast.value ?? ""} readOnly lang="json" className="flex-1" status={ast.error ? { kind: "error", text: ast.error } : undefined} />
          )}
        </div>
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "eslint-playground",
  name: "ESLint Playground",
  category: "Playgrounds",
  description: "Lint TypeScript with ESLint, try rules and fix problems",
  icon: ShieldAlert,
  keywords: ["eslint", "lint", "typescript", "typescript-eslint", "rules", "ast", "fix", "javascript", "tsx"],
  component: EslintPlayground,
};
