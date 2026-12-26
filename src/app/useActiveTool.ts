import { useCallback, useEffect, useState } from "react";
import { isWeb } from "../lib/platform";
import { pathFor, titleFor, toolIdFromPath } from "./route";
import { initialToolId } from "./settings";

const KEY = "devkit.lastTool";

/**
 * The open tool (null = the All tools home). The app remembers it across launches; on the web the address says which
 * tool is open, so links, bookmarks and the browser's Back button work.
 */
export function useActiveTool(web = isWeb) {
  const [activeId, setActiveIdState] = useState<string | null>(() =>
    web ? toolIdFromPath(location.pathname) : initialToolId(localStorage.getItem(KEY)),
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
