import { useEffect, useState } from "react";
import { isWeb } from "./platform";

const QUERY = "(max-width: 719px)";

/** Web version on a phone-sized window: the sidebar becomes a drawer. Always false in the app (min width 860). */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => isWeb && matchMedia(QUERY).matches);
  useEffect(() => {
    if (!isWeb) return;
    const mq = matchMedia(QUERY);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return narrow;
}
