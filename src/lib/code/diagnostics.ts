import { setDiagnostics, type Diagnostic } from "@codemirror/lint";
import type { EditorView } from "@codemirror/view";
import type { Problem } from "./engine";

/** Underlines problems in the editor, with the message on hover. Positions of an older text are cut to fit. */
export function showProblems(view: EditorView | null, problems: Problem[]) {
  if (!view) return;
  const end = view.state.doc.length;
  const diagnostics = problems.map((p): Diagnostic => {
    const from = Math.min(p.from, end);
    return { from, to: Math.max(from, Math.min(p.to, end)), severity: p.severity, message: p.message, source: p.rule };
  });
  view.dispatch(setDiagnostics(view.state, diagnostics));
}

/** Puts the cursor on a problem and scrolls it into view. */
export function goTo(view: EditorView | null, p: Problem) {
  if (!view) return;
  const at = Math.min(p.from, view.state.doc.length);
  view.dispatch({ selection: { anchor: at }, scrollIntoView: true });
  view.focus();
}
