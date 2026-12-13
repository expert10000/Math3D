import { expect, type Page } from "@playwright/test";
import { resolve } from "node:path";
import type { Graph2DDocument, MixedWorkspaceDocument, MixedWorkspaceEntry } from "@math3d/core";
import type { Graph2DReplayBundle } from "@math3d/kernel";

export async function savedMixedGraphEntries(page: Page): Promise<MixedWorkspaceEntry[]> {
  const workspace: MixedWorkspaceDocument = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!));
  return workspace.entries.filter(entry => entry.module === "graph2d");
}

export function savedGraphDocument(entry: MixedWorkspaceEntry): Graph2DDocument {
  if (entry.checkpoint.format !== "math3d.graph2d-document") throw new Error("Expected a saved Graph entry.");
  if (!entry.replay) return entry.checkpoint;
  const { Graph2DCommandAdapter } = require(resolve("packages/kernel/src/graph2dCommandAdapter.ts")) as typeof import("@math3d/kernel");
  return Graph2DCommandAdapter.restore(entry.replay.payload as unknown as Graph2DReplayBundle).document();
}

export const graphEditor = (page: Page) => page.getByRole("dialog", { name: /^(Create graph|Edit .+)$/ });

export async function openGraphType(page: Page, type: string): Promise<void> {
  const list = page.getByLabel("Graph functions", { exact: true });
  if (await list.isVisible()) await list.getByRole("button", { name: "Add Graph" }).click();
  else {
    const compact = page.locator(".graph2d-compact-panels > details:first-child");
    await compact.locator(":scope > summary").click();
    await compact.getByRole("button", { name: "Add Graph" }).click();
  }
  await page.getByRole("dialog", { name: "Choose graph type" }).getByRole("button", { name: type, exact: true }).click();
  await expect(graphEditor(page)).toBeVisible();
}

export async function saveGraphEditor(page: Page): Promise<void> {
  const editor = graphEditor(page);
  await editor.getByRole("button", { name: "Preview", exact: true }).click();
  await editor.getByRole("button", { name: /^(Create graph|Save changes)$/ }).click();
  await expect(editor).toBeHidden();
}

export async function editGraph(page: Page, label: string): Promise<void> {
  const list = page.getByLabel("Graph functions", { exact: true });
  if (await list.isVisible()) await list.getByRole("button", { name: `Select ${label}`, exact: true }).click();
  else {
    const compact = page.locator(".graph2d-compact-panels > details:first-child");
    await compact.locator(":scope > summary").click();
    await compact.getByRole("button", { name: `Select ${label}`, exact: true }).click();
  }
  const rightToggle = page.getByTestId("workspace-dock-right-toggle");
  if (await rightToggle.getAttribute("aria-pressed") === "true") {
    const workspaceTools = page.getByTestId("workspace-tools-panel");
    const wasOpen = await workspaceTools.isVisible();
    if (!wasOpen) await page.getByTestId("workspace-tools-toggle").click();
    await rightToggle.click();
    if (!wasOpen) await page.getByTestId("workspace-tools-toggle").click();
  }
  const dock = page.getByLabel("Graph inspector", { exact: true });
  if (await dock.isVisible()) await dock.getByRole("button", { name: "Edit graph" }).click();
  else {
    const compact = page.locator(".graph2d-compact-panels > details:has(> summary:text-is('Inspector'))");
    await compact.locator(":scope > summary").click();
    await compact.getByRole("button", { name: "Edit graph" }).click();
  }
  await expect(graphEditor(page)).toBeVisible();
}
