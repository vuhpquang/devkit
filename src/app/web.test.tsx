import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("../lib/platform", async (original) => ({ ...(await original<object>()), isWeb: true, FAVORITE_MOD: "⌥" }));

import App from "../App";
import { tools } from "../tools/registry";
import { pathFor, toolIdFromPath } from "./route";
import { useActiveTool } from "./useActiveTool";

const appOnly = tools.filter((t) => t.appOnly);

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});

describe("web version", () => {
  it("keeps the macOS and GitLab tools for the Mac app", () => {
    expect(appOnly.map((t) => t.id).sort()).toEqual(
      ["dns-switcher", "gitlab", "hosts-editor", "network-info", "network-throttle", "ping-traceroute", "port-inspector"].sort(),
    );
  });

  it("maps addresses to tools", () => {
    expect(toolIdFromPath("/json-format")).toBe("json-format");
    expect(toolIdFromPath("/json-format/")).toBe("json-format");
    expect(toolIdFromPath("/json-editor")).toBe("json-format");
    expect(toolIdFromPath("/")).toBeNull();
    expect(toolIdFromPath("/nope")).toBeNull();
    expect(pathFor(null)).toBe("/");
  });

  it("puts the open tool in the address and follows Back", () => {
    const { result } = renderHook(() => useActiveTool(true));
    act(() => result.current.setActiveId("uuid"));
    expect(location.pathname).toBe("/uuid");
    expect(document.title).toBe("UUID · DevKit".replace("UUID", tools.find((t) => t.id === "uuid")!.name));
    act(() => {
      history.replaceState(null, "", "/hash");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current.activeId).toBe("hash");
  });

  it("explains a Mac-only tool instead of opening it", async () => {
    history.replaceState(null, "", "/port-inspector");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<App />);
    expect(screen.getByText("Port Inspector needs the Mac app")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Get DevKit for Mac" }));
    expect(open).toHaveBeenCalledWith("https://github.com/vuhpquang/devkit/releases/latest", "_blank", "noopener");
  });

  it("counts only the tools that work here", () => {
    render(<App />);
    expect(screen.getByText(new RegExp(`${tools.length - appOnly.length} developer tools`))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: `${appOnly.length} more in the Mac app` })).toBeInTheDocument();
  });
});
