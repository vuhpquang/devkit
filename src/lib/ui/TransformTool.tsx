import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeftRight, FileText, WrapText } from "lucide-react";
import { Button, Segmented } from "./primitives";
import { EditorPane, Split, ToolBar, ToolBarDivider, ToolPage, type Status } from "./layout";
import { useEditorDefaults } from "./CodeEditor";
import type { Lang } from "./languages";
import { useHandoffText } from "../toolActive";
import { useSaved } from "../saved";

export type TransformResult = { ok: true; value: string; /** Status text instead of the mode's `okText`. */ note?: string } | { ok: false; error: string };

export interface TransformMode<M extends string> {
  value: M;
  label: string;
  /** A promise when the work needs a library that loads on use; keep the modes stable (`useMemo`) then. */
  run: (input: string) => TransformResult | Promise<TransformResult>;
  inputLang?: Lang;
  outputLang?: Lang;
  /** Status text when the transform succeeds, e.g. "Valid JSON". */
  okText?: string;
  placeholder?: string;
  /** Mode to switch to when the output is moved back into the input. */
  inverse?: M;
}

/**
 * Input → output tool that runs as you type. Modes are a segmented control; the result (or the error)
 * shows in the output pane's status line. Used by the formatters, converters and encoders.
 */
export function TransformTool<M extends string>({
  modes,
  initialMode,
  inputTitle = "Input",
  outputTitle = "Output",
  sample,
  options,
  wrapByDefault = false,
  outputActions,
}: {
  modes: TransformMode<M>[];
  initialMode?: M;
  inputTitle?: string;
  outputTitle?: string;
  /** Example input per mode (or one for all), loaded by the Sample button. */
  sample?: string | Partial<Record<M, string>>;
  /** Extra toolbar controls (indent etc.). */
  options?: ReactNode;
  wrapByDefault?: boolean;
  /** Buttons of the output pane, before Copy. */
  outputActions?: (output: string) => ReactNode;
}) {
  const handoff = useHandoffText();
  // Mode, input and wrap are saved per tool and come back after a relaunch; a hand-off wins over them.
  const [modeValue, setMode] = useSaved<M>("mode", initialMode ?? modes[0].value, {
    valid: (v) => modes.some((m) => m.value === v),
    prefer: modes.find((m) => m.value === handoff?.mode)?.value,
  });
  const [input, setInput] = useSaved("input", "", { prefer: handoff?.text });
  const defaults = useEditorDefaults();
  const [wrap, setWrap] = useSaved("wrap", wrapByDefault || defaults.wrap);
  const mode = modes.find((m) => m.value === modeValue) ?? modes[0];
  const deferred = useDeferredValue(input);

  const ran = useMemo(() => {
    const r = deferred.trim() ? mode.run(deferred) : null;
    // Caught here: React may drop a result before the effect below sees it.
    return r instanceof Promise ? r.catch((e: unknown): TransformResult => ({ ok: false, error: (e as Error).message ?? String(e) })) : r;
  }, [deferred, mode]);
  // An asynchronous mode: the last result stays until the new one is there, so typing doesn't blink.
  const [settled, setSettled] = useState<TransformResult | null>(null);
  useEffect(() => {
    if (!(ran instanceof Promise)) return setSettled(null);
    let current = true;
    void ran.then((r) => current && setSettled(r));
    return () => void (current = false);
  }, [ran]);
  const result = ran instanceof Promise ? settled : ran;
  const output = result?.ok ? result.value : "";

  const status: Status = !result
    ? { kind: "idle", text: ran ? "Working…" : "Type or paste input — the result updates as you type" }
    : result.ok
      ? { kind: "ok", text: result.note ?? mode.okText ?? "Done" }
      : { kind: "error", text: result.error };

  const sampleText = typeof sample === "string" ? sample : sample?.[mode.value];

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            {sampleText && (
              <Button size="sm" variant="ghost" icon={FileText} onClick={() => setInput(sampleText)}>
                Sample
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={WrapText}
              label={wrap ? "Don't wrap lines" : "Wrap lines"}
              aria-pressed={wrap}
              className={wrap ? "!text-accent-text !bg-accent-soft" : undefined}
              onClick={() => setWrap((w) => !w)}
            />
          </>
        }
      >
        {modes.length > 1 && (
          <Segmented
            label="Mode"
            value={mode.value}
            onChange={setMode}
            options={modes.map((m) => ({ value: m.value, label: m.label }))}
          />
        )}
        {mode.inverse && (
          <Button
            icon={ArrowLeftRight}
            label="Use output as input"
            disabled={!output}
            onClick={() => {
              setInput(output);
              setMode(mode.inverse!);
            }}
          />
        )}
        {options && (
          <>
            {modes.length > 1 && <ToolBarDivider />}
            {options}
          </>
        )}
      </ToolBar>
      <Split>
        <EditorPane
          title={inputTitle}
          value={input}
          onChange={setInput}
          lang={mode.inputLang}
          placeholder={mode.placeholder}
          wrap={wrap}
          autoFocus
        />
        <EditorPane title={outputTitle} value={output} readOnly lang={mode.outputLang} wrap={wrap} status={status} actions={outputActions?.(output)} />
      </Split>
    </ToolPage>
  );
}
