import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  const o = new MutationObserver(onChange);
  o.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => o.disconnect();
};

/** Whether the app shows its dark appearance, for libraries that take a theme instead of our tokens. */
export const useDark = () => useSyncExternalStore(subscribe, () => document.documentElement.classList.contains("dark"));
