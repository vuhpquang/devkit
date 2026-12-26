import { useCallback, useEffect, useState } from "react";
import { isWeb, toolRunsHere } from "../lib/platform";
import { getToolById } from "../tools/registry";
import { pathFor, titleFor, toolIdFromPath } from "./route";
import { initialToolId } from "./settings";

const KEY = "devkit.lastTool";

/** The remembered tool, unless this OS can't run it (a macOS-only tool opened on Windows falls back to the home). */
function restorable(id: string | null): string | null {
  const tool = id ? getToolById(id) : undefined;
  return tool && toolRunsHere(tool) ? id : null;
}

/**
 * The open tool (null = the All tools home). The app remembers it across launches; on the web the address says which
 * tool is open, so links, bookmarks and the browser's Back button work.
 */
export function useActiveTool(web = isWeb) {
  const [activeId, setActiveIdState] = useState<string | null>(() =>
    web ? toolIdFromPath(location.pathname) : restorable(initialToolId(localStorage.getItem(KEY))),
  );
  const setActiveId = useCallback(
    (id: string | null) => {
      setActiveIdState(id);
      if (web) {
        if (location.pathname !== pathFor(id)) history.pushState(null, "", pathFor(id));
        return;
      }
      if (id) localStorage.setItem(KEY, id);
      else localStorage.removeItem(KEY);
    },
    [web],
  );
  useEffect(() => {
    if (!web) return;
    const onPop = () => setActiveIdState(toolIdFromPath(location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [web]);
  useEffect(() => {
    if (web) document.title = titleFor(activeId);
  }, [web, activeId]);
  return { activeId, setActiveId };
}
