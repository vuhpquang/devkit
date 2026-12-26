import { Suspense, lazy, useRef, useState } from "react";
import { FolderOpen, ImageDown, PenTool, Save } from "lucide-react";
import type { ToolDef } from "../types";
import { Button, Notice, Spinner, ToolBar, ToolPage, cx } from "../../lib/ui";
import { useSavedDoc } from "../../lib/docs";
import { openFile, saveBytes, useFileDrop, type OpenedFile } from "../../lib/files";
import { useDark } from "../../lib/useDark";
import type { BoardHandle, Drawing } from "../../lib/heavy/excalidraw.heavy";

const Board = lazy(() => {
  // Fonts come with DevKit (vite.heavy.ts), not from Excalidraw's servers.
  (window as { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = "/excalidraw/";
  return import("../../lib/heavy/excalidraw.heavy");
});

const Loading = () => (
  <div className="h-full grid place-items-center text-fg-muted">
    <Spinner size={18} />
  </div>
);

function ExcalidrawTool() {
  const doc = useSavedDoc<Drawing>("drawing", 500);
  const board = useRef<BoardHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<OpenedFile | null>(null);
  const dark = useDark();

  const run = (what: string, work: () => Promise<unknown>) => () =>
    void work().then(
      () => setError(null),
      (e) => setError(`Couldn't ${what}: ${(e as Error).message ?? e}`),
    );
  const place = (f: OpenedFile) => {
    setReplacing(null);
    run(`open ${f.name}`, () => board.current!.open(f.bytes, f.name))();
  };
  const load = (f: OpenedFile) => {
    if (!board.current) return;
    if (board.current.empty() || f.name.endsWith(".excalidrawlib")) place(f);
    else setReplacing(f);
  };
  const { dragging, dropProps } = useFileDrop((f) => /\.(excalidraw|excalidrawlib|json)$/i.test(f.name) && load(f), setError);

  return (
    <ToolPage>
      <ToolBar
        end={
          <>
            <Button size="sm" variant="ghost" icon={FolderOpen} disabled={!ready} onClick={run("open the file", async () => {
              const f = await openFile("Excalidraw", ["excalidraw", "excalidrawlib", "json"]);
              if (f) load(f);
            })}>
              Open…
            </Button>
            <Button size="sm" variant="ghost" icon={Save} disabled={!ready} onClick={run("save", () => saveBytes("drawing.excalidraw", board.current!.file(), "application/json"))}>
              Save…
            </Button>
            <Button size="sm" icon={ImageDown} disabled={!ready} onClick={run("save", async () => saveBytes("drawing.svg", await board.current!.svg(), "image/svg+xml"))}>
              SVG…
            </Button>
            <Button size="sm" icon={ImageDown} disabled={!ready} onClick={run("save", async () => saveBytes("drawing.png", await board.current!.png(), "image/png"))}>
              PNG…
            </Button>
          </>
        }
      >
        <span className="text-sm text-fg-faint">Your drawing is kept on this device</span>
      </ToolBar>
      {error && <Notice>{error}</Notice>}
      {doc.failed && <Notice>Couldn't store the drawing on this device. Save it as a file before you close DevKit.</Notice>}
      {replacing && (
        <Notice tone="info">
          <span className="flex items-center gap-2 flex-wrap">
            Open {replacing.name}? It replaces the current drawing.
            <Button size="sm" onClick={() => setReplacing(null)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={() => place(replacing)}>
              Replace
            </Button>
          </span>
        </Notice>
      )}
      <div {...dropProps} className={cx("dk-excalidraw flex-1 min-h-0 rounded-lg border border-line overflow-hidden", dragging && "ring-2 ring-accent")}>
        {doc.initial === undefined ? (
          <Loading />
        ) : (
          <Suspense fallback={<Loading />}>
            <Board
              initial={doc.initial}
              dark={dark}
              onChange={doc.save}
              onReady={(h) => {
                board.current = h;
                setReady(true);
              }}
            />
          </Suspense>
        )}
      </div>
    </ToolPage>
  );
}

export const tool: ToolDef = {
  id: "excalidraw",
  name: "Excalidraw",
  category: "Playgrounds",
  description: "Sketch diagrams and wireframes on a hand-drawn whiteboard",
  icon: PenTool,
  keywords: ["excalidraw", "draw", "whiteboard", "sketch", "diagram", "wireframe", "canvas"],
  component: ExcalidrawTool,
};
