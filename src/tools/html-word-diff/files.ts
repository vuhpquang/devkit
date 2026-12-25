import { useEffect, useRef, useState, type DragEvent } from "react";
import { useToolActive } from "../../lib/toolActive";
import { baseName, extOf, inApp } from "../image-converter/files";
import { parseDocx } from "./docx";
import { decodeHtml, parseHtml } from "./html";
import type { Doc } from "./model";

export const EXTS = ["html", "htm", "docx"];
export const WRONG_FILE = "Open an HTML or .docx file. Google Docs: File → Download → Microsoft Word.";

export function readDoc(name: string, bytes: Uint8Array, path: string | null): Doc {
  const ext = extOf(name);
  if (!EXTS.includes(ext)) throw new Error(WRONG_FILE);
  const parsed = ext === "docx" ? parseDocx(bytes) : { blocks: parseHtml(decodeHtml(bytes)), tracked: false };
  if (!parsed.blocks.length) throw new Error(`${name} has no text to compare.`);
  return { name, kind: ext === "docx" ? "docx" : "html", path, ...parsed };
}

export async function readPath(path: string): Promise<Doc> {
  const name = baseName(path);
  if (!EXTS.includes(extOf(name))) throw new Error(WRONG_FILE);
  const { readFile } = await import("@tauri-apps/plugin-fs");
  return readDoc(name, await readFile(path), path);
}

const readBlob = async (f: File) => readDoc(f.name, new Uint8Array(await f.arrayBuffer()), null);

/** Open… dialog; null when cancelled. */
export async function pickDoc(): Promise<Doc | null> {
  if (!inApp()) {
    return new Promise((resolve, reject) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = EXTS.map((e) => `.${e}`).join(",");
      input.onchange = () => (input.files?.[0] ? readBlob(input.files[0]).then(resolve, reject) : resolve(null));
      input.oncancel = () => resolve(null);
      input.click();
    });
  }
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, directory: false, filters: [{ name: "HTML or Word", extensions: EXTS }] });
  return typeof path === "string" ? readPath(path) : null;
}

/** Up to two files dropped on the window: Tauri events in the app, HTML drop in a browser. */
export function useDocDrop(onDocs: (docs: Doc[]) => void, onError: (e: unknown) => void) {
  const active = useToolActive();
  const [dragging, setDragging] = useState(false);
  const handlers = useRef({ onDocs, onError });
  handlers.current = { onDocs, onError };
  const accept = useRef(async (reads: Promise<Doc>[]) => {
    try {
      const docs = await Promise.all(reads);
      if (docs.length) handlers.current.onDocs(docs);
    } catch (e) {
      handlers.current.onError(e);
    }
  }).current;

  useEffect(() => {
    if (!inApp() || !active) return;
    let unlisten: (() => void) | undefined;
    let cancelled = false;
    import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) =>
        getCurrentWebview().onDragDropEvent(({ payload: p }) => {
          if (p.type === "enter") setDragging(true);
          else if (p.type === "leave") setDragging(false);
          else if (p.type === "drop") {
            setDragging(false);
            void accept(p.paths.slice(0, 2).map(readPath));
          }
        }),
      )
      .then((u) => (cancelled ? u() : (unlisten = u)))
      .catch(() => {});
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [active, accept]);

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (inApp()) return;
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDrop: (e: DragEvent) => {
      if (inApp()) return;
      e.preventDefault();
      setDragging(false);
      void accept([...e.dataTransfer.files].slice(0, 2).map(readBlob));
    },
  };
  return { dragging, dropProps };
}
