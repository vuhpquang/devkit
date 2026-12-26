import "@testing-library/jest-dom";

// The Mac app is the reference: shortcuts read ⌘ and the macOS-only tools are listed, as on the owner's Mac.
// Tests of Windows/Linux labels pass `apple = false` explicitly.
Object.defineProperty(navigator, "platform", { value: "MacIntel", configurable: true });

// jsdom doesn't implement matchMedia; the theme provider relies on it.
if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

// CodeMirror measures text with Range rects, which jsdom doesn't implement.
if (typeof Range !== "undefined" && !Range.prototype.getClientRects) {
  const rect = { x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, toJSON: () => ({}) };
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => rect as DOMRect;
}
