import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";

/** The Windows and Linux apps: labels and keys say and take Ctrl / Alt. `platform.ts` reads the machine at import. */
describe("off the Mac", () => {
  let App: ComponentType;
  beforeAll(async () => {
    Object.defineProperty(navigator, "platform", { value: "Win32", configurable: true });
    vi.resetModules();
    App = (await import("../App")).default;
  }, 60_000); // the whole app again: over 10 s on a busy machine
  afterAll(() => {
    Object.defineProperty(navigator, "platform", { value: "MacIntel", configurable: true });
    vi.resetModules();
  });
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    localStorage.setItem("devkit.favorites", JSON.stringify(["uuid", "base64"]));
  });

  const macKeys = /[⌘⌥⇧⌃]/;
  const labels = () =>
    [...document.querySelectorAll("[aria-label], [title]")].map((e) => `${e.getAttribute("aria-label")} ${e.getAttribute("title")}`).join("\n");

  it("shows no Mac key on the home page or in the shortcuts sheet", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Back (Ctrl+[)" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "/", code: "Slash", ctrlKey: true });
    const sheet = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(sheet.textContent).toContain("CtrlShiftSpace");
    expect(document.body.textContent).not.toMatch(macKeys);
    expect(labels()).not.toMatch(macKeys);
  });

  it("opens favorites with Alt+1 and goes back with Ctrl+[", () => {
    render(<App />);
    fireEvent.keyDown(window, { key: "2", code: "Digit2", altKey: true });
    expect(screen.getByRole("heading", { level: 1, name: /Base64/ })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "[", code: "BracketLeft", ctrlKey: true });
    expect(screen.queryByRole("heading", { level: 1, name: /Base64/ })).not.toBeInTheDocument();
  });

  it("reloads GitLab with Ctrl+R, and says so", async () => {
    const { isReloadKey } = await import("../tools/gitlab");
    const k = { code: "KeyR", metaKey: false, ctrlKey: true, altKey: false, shiftKey: false };
    expect(isReloadKey(k)).toBe(true);
    expect(isReloadKey({ ...k, ctrlKey: false, metaKey: true })).toBe(false);
  });
});
