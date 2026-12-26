import { useRef } from "react";
import { Excalidraw, MainMenu, exportToBlob, exportToSvg, loadFromBlob, loadLibraryFromBlob, serializeAsJSON } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import "./excalidraw.css";

type Api = Parameters<NonNullable<React.ComponentProps<typeof Excalidraw>["excalidrawAPI"]>>[0];
type Library = Parameters<NonNullable<React.ComponentProps<typeof Excalidraw>["onLibraryChange"]>>[0];

/** What DevKit keeps: a normal `.excalidraw` file, and the shapes added to the library. */
export interface Drawing {
  scene: string;
  library?: Library;
}

export interface BoardHandle {
  file: () => string;
  open: (bytes: Uint8Array, name: string) => Promise<void>;
  png: () => Promise<Uint8Array>;
  svg: () => Promise<string>;
  empty: () => boolean;
}

export default function Board({ initial, dark, onChange, onReady }: { initial: Drawing | null; dark: boolean; onChange: (d: () => Drawing) => void; onReady: (h: BoardHandle) => void }) {
  const api = useRef<Api | null>(null);
  const library = useRef<Library | undefined>(initial?.library);
  const version = useRef("");

  const file = () => {
    const a = api.current!;
    return serializeAsJSON(a.getSceneElements(), a.getAppState(), a.getFiles(), "local");
  };
  const current = (): Drawing => ({ scene: file(), library: library.current });
  const picture = () => {
    const a = api.current!;
    return { elements: a.getSceneElements(), appState: { ...a.getAppState(), exportBackground: true, exportWithDarkMode: false }, files: a.getFiles() };
  };

  return (
    <Excalidraw
      excalidrawAPI={(a) => {
        api.current = a;
        onReady({
          file,
          empty: () => a.getSceneElements().length === 0,
          open: async (bytes, name) => {
            const blob = new File([bytes as BlobPart], name, { type: name.endsWith("lib") ? "application/vnd.excalidrawlib+json" : "application/json" });
            if (name.endsWith(".excalidrawlib")) {
              await a.updateLibrary({ libraryItems: await loadLibraryFromBlob(blob), merge: true, openLibraryMenu: true });
              return;
            }
            const data = await loadFromBlob(blob, null, null);
            a.addFiles(Object.values(data.files ?? {}));
            a.updateScene({ elements: data.elements, appState: { viewBackgroundColor: data.appState.viewBackgroundColor } });
            a.scrollToContent(undefined, { fitToContent: true });
          },
          png: async () => new Uint8Array(await (await exportToBlob({ ...picture(), mimeType: "image/png", getDimensions: (w: number, h: number) => ({ width: w * 2, height: h * 2, scale: 2 }) })).arrayBuffer()),
          svg: async () => (await exportToSvg(picture())).outerHTML,
        });
      }}
      initialData={async () => {
        if (!initial?.scene) return null;
        const data = await loadFromBlob(new Blob([initial.scene], { type: "application/json" }), null, null);
        return { ...data, libraryItems: initial.library, scrollToContent: true };
      }}
      theme={dark ? "dark" : "light"}
      onChange={(elements, state) => {
        // Also called for every pointer move: only a changed drawing is stored.
        const v = `${elements.length}:${elements.reduce((n, e) => n + e.version, 0)}:${state.viewBackgroundColor}`;
        if (version.current && v !== version.current) onChange(current);
        version.current = v;
      }}
      onLibraryChange={(items) => {
        library.current = items;
        if (api.current && version.current) onChange(current);
      }}
      UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, toggleTheme: false } }}
      aiEnabled={false}
      autoFocus
    >
      <MainMenu>
        <MainMenu.DefaultItems.SearchMenu />
        <MainMenu.DefaultItems.Help />
        <MainMenu.DefaultItems.ClearCanvas />
        <MainMenu.Separator />
        <MainMenu.DefaultItems.ChangeCanvasBackground />
      </MainMenu>
    </Excalidraw>
  );
}
