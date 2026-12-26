import { fireEvent, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { renderTool, savedValue } from "../../test/renderTool";
import { tool } from "./index";

it("remembers the Wi-Fi network but never its password", () => {
  renderTool(tool.component, tool.id);
  fireEvent.click(screen.getByRole("radio", { name: "Wi-Fi" }));
  fireEvent.change(screen.getByLabelText("Name (SSID)"), { target: { value: "Home" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "hunter2hunter2" } });
  expect(screen.getByLabelText("Password")).toHaveValue("hunter2hunter2");
  expect(savedValue("qr-code", "network")).toMatchObject({ ssid: "Home" });
  expect(JSON.stringify({ ...localStorage })).not.toContain("hunter2");
});
