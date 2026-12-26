import { useEffect, useRef, useState, type DragEvent } from "react";
import { inApp } from "../app/menuEvents";
import { useToolActive } from "./toolActive";

/** Opening, dropping and saving any file: Tauri dialogs in the app, file inputs and downloads in a browser. */

export interface OpenedFile {
  name: string;
  bytes: Uint8Array;
}

const baseName = (path: string) => path.split(/[/\\]/).pop() || path;

async function readPath(path: string): Promise<OpenedFile> {
  const { readFile } = await import("@tauri-apps/plugin-fs");
  return { name: baseName(path), bytes: await readFile(path) };
}

const readBlob = async (f: File): Promise<OpenedFile> => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });

/** Open… dialog; null when cancelled. `extensions` without dots; none = any file. */
export async function openFile(label: string, extensions: string[] = []): Promise<OpenedFile | null> {
  if (inApp()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const path = await open({ multiple: false, directory: false, filters: extensions.length ? [{ name: label, extensions }] : [] });
    return typeof path === "string" ? readPath(path) : null;
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = extensions.map((e) => `.${e}`).join(",");
    input.onchange = () => (input.files?.[0] ? readBlob(input.files[0]).then(resolve, reject) : resolve(null));
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}

/** Text of a file, or an error when it is binary. */
export function decodeText(bytes: Uint8Array): string {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (!text.includes("\0")) return text;
  } catch {
    /* not UTF-8 */
  }
  throw new Error("This isn't a text file.");
}

/** Save…; returns the file name, or null when cancelled. */
export async function saveBytes(name: string, bytes: Uint8Array | string, mime = "application/octet-stream"): Promise<string | null> {
  const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  if (inApp()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const ext = /\.([^./\\]+)$/.exec(name)?.[1];
    const path = await save({ defaultPath: name, filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
    if (!path) return null;
    const { writeFile } = await import("@tauri-apps/plugin-fs");
    await writeFile(path, data);
    return baseName(path);
  }
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return name;
}

/** Files dropped anywhere on the window (app) or on the element with `dropProps` (browser), while the tool is open. */
export function useFileDrop(onFile: (f: OpenedFile) => void, onError?: (message: string) => void) {
  const active = useToolActive();
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onFile);
  handler.current = onFile;
  const failed = useRef(onError);
  failed.current = onError;
  const fail = (e: unknown) => failed.current?.(`Couldn't open the file: ${(e as Error).message ?? e}`);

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
            if (p.paths[0]) readPath(p.paths[0]).then((f) => handler.current(f), fail);
          }
        }),
      )
      .then((u) => (cancelled ? u() : (unlisten = u)))
      .catch(() => {});
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [active]);

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (inApp() || !e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: () => setDragging(false),
    onDropCapture: (e: DragEvent) => {
      const f = e.dataTransfer.files[0];
      if (inApp() || !f) return;
      e.preventDefault();
      e.stopPropagation();
      setDragging(false);
      readBlob(f).then((x) => handler.current(x), fail);
    },
  };
  return { dragging, dropProps };
}
