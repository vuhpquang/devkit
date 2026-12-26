import { describe, expect, it } from "vitest";
import { onlyMod, shortcut, toolRunsHere } from "./platform";

describe("platform", () => {
  it("names shortcuts for the keyboard at hand", () => {
    expect(shortcut("Find a tool (⌘K)", true)).toBe("Find a tool (⌘K)");
    expect(shortcut("Find a tool (⌘K)", false)).toBe("Find a tool (Ctrl+K)");
    expect(shortcut("⌥3", false)).toBe("Alt+3");
    expect(shortcut("⌘", false)).toBe("Ctrl");
    expect(shortcut("⌥", false)).toBe("Alt");
    expect(shortcut("Settings (⌘,)", false)).toBe("Settings (Ctrl+,)");
    expect(shortcut("⌘E or the button", false)).toBe("Ctrl+E or the button");
  });
  it("takes ⌘ on a Mac and Ctrl elsewhere", () => {
    const e = { metaKey: false, ctrlKey: true, altKey: false, shiftKey: false };
    expect(onlyMod(e, true)).toBe(false);
    expect(onlyMod(e, false)).toBe(true);
    expect(onlyMod({ ...e, shiftKey: true }, false)).toBe(false);
  });
  it("shows Ctrl and keeps the macOS-only tools on Apple devices alone", () => {
    expect(shortcut("Find (⌘K)", false)).toBe("Find (Ctrl+K)");
    expect(toolRunsHere({ macOnly: true }, true)).toBe(true);
    expect(toolRunsHere({ macOnly: true }, false)).toBe(false);
    expect(toolRunsHere({}, false)).toBe(true);
  });
});
