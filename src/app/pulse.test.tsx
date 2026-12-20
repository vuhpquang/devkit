import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";

const invoke = vi.fn((..._a: unknown[]) => Promise.resolve());
let tauri = true;
vi.mock("@tauri-apps/api/core", () => ({ invoke: (...a: unknown[]) => invoke(...a), isTauri: () => tauri }));

import { createOpenTracker, featureId, usePulseSettings, useToolOpenedEvent, REOPEN_WINDOW_MS } from "./pulse";

describe("Pulse (page side)", () => {
  beforeEach(() => {
    invoke.mockClear();
    tauri = true;
  });

  it("turns registry ids into snake_case feature ids", () => {
    expect(featureId("json-format")).toBe("json_format");
    expect(featureId("base64")).toBe("base64");
    expect(featureId("svg-react-x")).toBe("svg_react_x");
  });

  it("counts a tool once per few seconds, other tools independently", () => {
    const track = createOpenTracker();
    expect(track("jwt", 0)).toBe(true);
    expect(track("jwt", 1000)).toBe(false);
    expect(track("uuid", 1500)).toBe(true);
    expect(track("jwt", 2000)).toBe(false);
    expect(track("jwt", REOPEN_WINDOW_MS)).toBe(true);
    expect(track("jwt", REOPEN_WINDOW_MS + 10)).toBe(false);
  });

  it("syncs the switch and build to Rust, again when the switch changes", () => {
    const { rerender } = renderHook(({ on }) => usePulseSettings(on, "312"), { initialProps: { on: true } });
    expect(invoke).toHaveBeenLastCalledWith("pulse_configure", { enabled: true, build: "312" });
    rerender({ on: false });
    expect(invoke).toHaveBeenLastCalledWith("pulse_configure", { enabled: false, build: "312" });
  });

  it("sends only the tool id when a tool opens, debounced, and nothing when off", () => {
    const { rerender } = renderHook(({ id, on }) => useToolOpenedEvent(id, on), {
      initialProps: { id: "json-format" as string | null, on: true },
    });
    expect(invoke).toHaveBeenCalledWith("pulse_feature_opened", { feature: "json_format" });
    rerender({ id: "jwt", on: true });
    rerender({ id: "json-format", on: true }); // back within 5 s: not counted again
    rerender({ id: null, on: true }); // the All tools home is not a feature
    expect(invoke.mock.calls.map((c) => (c[1] as { feature: string }).feature)).toEqual(["json_format", "jwt"]);
    invoke.mockClear();
    rerender({ id: "uuid", on: false });
    expect(invoke).not.toHaveBeenCalled();
  });

  it("does nothing in a plain browser (npm run dev)", () => {
    tauri = false;
    renderHook(() => usePulseSettings(true, "1"));
    renderHook(() => useToolOpenedEvent("jwt", true));
    expect(invoke).not.toHaveBeenCalled();
  });
});
