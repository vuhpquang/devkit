import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderTool, savedValue } from "../../test/renderTool";
import { tool } from "./index";

describe("HTML / Word Diff", () => {
  beforeEach(() => localStorage.clear());

  it("steps through differences and comes back after a relaunch", async () => {
    const first = renderTool(tool.component, tool.id);
    expect(screen.getByText("Compare an HTML page with a Word file")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sample" }));
    expect(screen.getByRole("status")).toHaveTextContent("4 differences");
    await userEvent.click(screen.getByRole("button", { name: "Next difference" }));
    expect(screen.getByRole("status")).toHaveTextContent("1 of 4");
    expect(document.querySelector('[data-row][aria-current="true"]')).toHaveTextContent(/60 minutes.*45 minutes/);
    await userEvent.click(screen.getByRole("button", { name: "Previous difference" }));
    expect(screen.getByRole("status")).toHaveTextContent("4 of 4");

    await userEvent.click(screen.getByRole("button", { name: "Only differences" }));
    expect(document.querySelectorAll("[data-row]")).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.queryByRole("region", { name: "Differences" })).toBeNull();
    expect(savedValue(tool.id, "only")).toBe(true);
    first.unmount();

    renderTool(tool.component, tool.id);
    expect(screen.getByRole("status")).toHaveTextContent("4 differences");
    expect(document.querySelectorAll("[data-row]")).toHaveLength(4);
    expect(screen.queryByRole("region", { name: "Differences" })).toBeNull();
  });

  it("swaps and clears", async () => {
    renderTool(tool.component, tool.id);
    await userEvent.click(screen.getByRole("button", { name: "Sample" }));
    await userEvent.click(screen.getByRole("button", { name: "Swap sides" }));
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent("Word");
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByText("Compare an HTML page with a Word file")).toBeInTheDocument();
  });
});
