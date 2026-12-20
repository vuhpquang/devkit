import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { parseDays, tool } from "./index";

const BASE = "https://gitlab.example.com";

describe("GitLab tool", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it("asks to connect before anything is filled in, with no defaults", () => {
    const C = tool.component;
    render(<C />);
    expect(screen.getByText("Connect to GitLab")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("https://gitlab.example.com")).toHaveValue("");
    expect(screen.getByRole("button", { name: /Load/ })).toBeDisabled();
  });

  it("switches between pipelines and merge requests", async () => {
    const C = tool.component;
    render(<C />);
    expect(screen.queryByLabelText("Role")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Merge requests" }));
    expect(screen.getByLabelText("Role")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("devkit.gitlab")!).tab).toBe("mrs");
  });

  it("keeps Days separate for each tab", async () => {
    const C = tool.component;
    render(<C />);
    const days = () => screen.getByRole("spinbutton", { name: "Days" });
    fireEvent.change(days(), { target: { value: "7" } });
    await userEvent.click(screen.getByRole("radio", { name: "Merge requests" }));
    expect(days()).toHaveValue(30);
    await userEvent.click(screen.getByRole("radio", { name: "Pipelines" }));
    expect(days()).toHaveValue(7);
    const saved = JSON.parse(localStorage.getItem("devkit.gitlab")!);
    expect([saved.pipelines.days, saved.mrs.days]).toEqual([7, 30]);
    expect(screen.queryByLabelText("Auto refresh")).not.toBeInTheDocument();
  });

  it("lets the Days field be cleared and retyped", async () => {
    const C = tool.component;
    render(<C />);
    const days = screen.getByRole("spinbutton", { name: "Days" });
    await userEvent.clear(days);
    expect(days).toHaveValue(null);
    await userEvent.type(days, "7");
    expect(days).toHaveValue(7);
    expect(JSON.parse(localStorage.getItem("devkit.gitlab")!).pipelines.days).toBe(7);
    // "700" is out of range: the last valid value (70) stays saved, and leaving the field shows it again.
    await userEvent.type(days, "00");
    expect(days).toHaveValue(700);
    expect(JSON.parse(localStorage.getItem("devkit.gitlab")!).pipelines.days).toBe(70);
    await userEvent.tab();
    expect(days).toHaveValue(70);
  });

  it("parses Days as a whole number 1–365", () => {
    expect(parseDays("10")).toBe(10);
    expect(parseDays("")).toBeNull();
    expect(parseDays("0")).toBeNull();
    expect(parseDays("366")).toBeNull();
    expect(parseDays("1.5")).toBeNull();
  });

  it("loads merge requests with the token in a header, never in the URL", async () => {
    const calls: string[] = [];
    const tokens: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: { headers: Record<string, string> }) => {
        calls.push(url);
        // REST sends the token as PRIVATE-TOKEN, GraphQL (tried first) as a Bearer token.
        tokens.push(init.headers["PRIVATE-TOKEN"] ?? init.headers.Authorization?.replace(/^Bearer /, ""));
        const u = new URL(url);
        const body = u.pathname.endsWith("/merge_requests/")
          ? u.searchParams.get("author_username")
            ? [
                {
                  id: 7,
                  iid: 3,
                  project_id: 1,
                  title: "Add login page",
                  state: "merged",
                  web_url: `${BASE}/team/app/-/merge_requests/3`,
                  references: { full: "team/app!3" },
                  source_branch: "feature/login",
                  target_branch: "main",
                  created_at: "2026-01-01T00:00:00Z",
                  updated_at: "2026-01-02T00:00:00Z",
                  merged_at: "2026-01-01T02:00:00Z",
                  author: { username: "dev" },
                  reviewers: [],
                },
              ]
            : []
          : [];
        return { ok: true, status: 200, json: async () => body };
      }),
    );
    localStorage.setItem("devkit.gitlab", JSON.stringify({ base: BASE, token: "secret", user: "dev", tab: "mrs" }));
    const C = tool.component;
    render(<C />);
    // Nothing is fetched until Load is pressed.
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: /Load/ }));
    expect(await screen.findByText("Add login page")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/1 merge requests/));
    expect(calls.length).toBeGreaterThanOrEqual(3);
    expect(tokens.every((t) => t === "secret")).toBe(true);
    expect(calls.every((c) => !c.includes("secret"))).toBe(true);
    // GraphQL answers nothing usable here, so the tab falls back to the REST merge request lists.
    expect(calls.every((c) => ["/api/v4/merge_requests/", "/api/graphql"].includes(new URL(c).pathname))).toBe(true);
    expect(calls.some((c) => new URL(c).pathname === "/api/v4/merge_requests/")).toBe(true);
  });

  it("reloads with ⌘R", async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => [] }));
    vi.stubGlobal("fetch", fetch);
    localStorage.setItem("devkit.gitlab", JSON.stringify({ base: BASE, token: "t", user: "dev", tab: "mrs" }));
    const C = tool.component;
    render(<C />);
    expect(fetch).not.toHaveBeenCalled();
    const e = new KeyboardEvent("keydown", { code: "KeyR", key: "r", metaKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
  });

  it("explains a rejected token", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })),
    );
    localStorage.setItem("devkit.gitlab", JSON.stringify({ base: BASE, token: "bad", user: "dev", tab: "mrs" }));
    const C = tool.component;
    render(<C />);
    await userEvent.click(screen.getByRole("button", { name: /Load/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/token/);
  });
});
