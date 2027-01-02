import { describe, expect, it } from "vitest";
import {
  currentWorkspaceLayout,
  fitWorkspaceDocks,
  parseWorkspaceDockLayouts,
  recommendedWorkspaceDockLayout,
  readWorkspaceLayout,
  workspaceLayoutPreset,
  writeWorkspaceLayout,
} from "./workspaceDocks";

describe("professional workspace docks", () => {
  it("recognizes each named preset and recognizes layout edits as custom", () => {
    for (const name of ["standard", "visualization", "analysis", "comparison", "research", "presentation"] as const) {
      const preset = workspaceLayoutPreset("graphs", name);
      expect(currentWorkspaceLayout("graphs", preset, name === "presentation")).toBe(name);
      expect(currentWorkspaceLayout("graphs", { ...preset, left: 299 }, name === "presentation"))
        .toBe(name === "presentation" ? "presentation" : "custom");
    }
  });

  it("reads legacy persisted layouts without allocating a custom layout for untouched modules", () => {
    expect(parseWorkspaceDockLayouts('{"graphs":{"left":400,"right":900,"rightCollapsed":true},"geometry":null}')).toEqual({
      graphs: { left: 400, right: 640, leftCollapsed: false, rightCollapsed: true, viewerMaximized: false },
    });
    expect(parseWorkspaceDockLayouts("{")).toEqual({});
    expect(recommendedWorkspaceDockLayout("geometry").left).toBe(460);
  });

  it("fits both desktop docks within a viewer budget without changing stored widths", () => {
    const saved = { ...recommendedWorkspaceDockLayout("graphs"), left: 640, right: 640 };
    const fitted = fitWorkspaceDocks(saved, 1366);
    expect(fitted.left).toBeGreaterThanOrEqual(240);
    expect(fitted.right).toBeGreaterThanOrEqual(240);
    expect(1366 - fitted.left - fitted.right - 16).toBeGreaterThanOrEqual(360);
    expect(fitWorkspaceDocks(saved, 1920)).toBe(saved);
    expect(fitWorkspaceDocks({ ...saved, leftCollapsed: true }, 1200).right).toBe(640);
    expect(saved).toMatchObject({ left: 640, right: 640 });
  });

  it("round-trips an exact custom layout and rejects the wrong workspace or invalid dimensions", () => {
    const layout = { ...recommendedWorkspaceDockLayout("graphs"), left: 332, rightCollapsed: true };
    const exported = writeWorkspaceLayout("graphs", layout, false);
    expect(readWorkspaceLayout(exported, "graphs")).toEqual({ preset: "custom", layout });
    expect(() => readWorkspaceLayout(exported, "geometry")).toThrow(/this workspace/);
    expect(() => readWorkspaceLayout(exported.replace("332", "2332"), "graphs")).toThrow(/invalid settings/);
    const presentation = workspaceLayoutPreset("graphs", "presentation");
    expect(readWorkspaceLayout(writeWorkspaceLayout("graphs", presentation, true), "graphs").preset).toBe("presentation");
  });
});
