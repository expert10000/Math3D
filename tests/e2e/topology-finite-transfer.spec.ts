import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("downloads and imports finite-topology files atomically, retaining unfinished families", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await ctx.page.getByRole("button", { name: "Open Sets & Topologies", exact: true }).click();
    const explorer = ctx.page.getByTestId("topology-open-sets-explorer"), transfer = explorer.getByTestId("topology-finite-transfer");
    await transfer.getByText("Import / export finite topology", { exact: true }).click();
    await explorer.getByRole("button", { name: "Indiscrete", exact: true }).click();
    const exported = JSON.parse(await transfer.getByLabel("Current finite-topology JSON", { exact: true }).inputValue());
    expect(exported).toEqual({ format: "math3d-finite-topology", version: 1, universe: ["a", "b", "c"], openSets: [[], ["a", "b", "c"]] });
    const path = test.info().outputPath("finite-topology.json");
    await mkdir(dirname(path), { recursive: true });
    await ctx.app.evaluate(({ BrowserWindow }, savePath) => {
      BrowserWindow.getAllWindows()[0]!.webContents.session.once("will-download", (_event, item) => item.setSavePath(savePath));
    }, path);
    await transfer.getByRole("button", { name: "Download finite topology", exact: true }).click();
    await expect.poll(async () => { try { return JSON.parse(await readFile(path, "utf8")); } catch { return null; } }).toEqual(exported);
    await explorer.getByRole("button", { name: "Clear family", exact: true }).click();
    await transfer.getByLabel("Import topology file", { exact: true }).setInputFiles(path);
    const verdict = explorer.getByTestId("topology-open-sets-verdict");
    await expect(verdict).toContainText("2 of 8"); await expect(verdict).toContainText("Valid topology");
    await transfer.getByLabel("Finite-topology import JSON", { exact: true }).fill(JSON.stringify({ ...exported, version: 2 }));
    await transfer.getByRole("button", { name: "Import JSON", exact: true }).click();
    await expect(transfer.getByRole("alert")).toContainText("version 1");
    await expect(verdict).toContainText("2 of 8");
    const unfinished = { ...exported, openSets: [[], ["a"], ["b"], ["a", "b", "c"]] };
    await transfer.getByLabel("Import topology file", { exact: true }).setInputFiles({ name: "unfinished.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(unfinished)) });
    await expect(verdict).toContainText("Not a topology"); await expect(verdict).toContainText("4 of 8");
    await expect(explorer.getByTestId("topology-open-sets-union")).toContainText("{a} ∪ {b} = {a, b} ∉ T");
    expect(JSON.parse(await transfer.getByLabel("Current finite-topology JSON", { exact: true }).inputValue())).toEqual(unfinished);
    await transfer.getByLabel("Import topology file", { exact: true }).setInputFiles({ name: "oversized.json", mimeType: "application/json", buffer: Buffer.alloc(65537, 32) });
    await expect(transfer.getByRole("alert")).toContainText("64 KiB");
    await expect(verdict).toContainText("4 of 8");
    await ctx.page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await ctx.page.getByRole("button", { name: "Open Sets & Topologies", exact: true }).click();
    await expect(verdict).toContainText("Not a topology"); await expect(verdict).toContainText("4 of 8");
  } finally { await closeSurfaceApp(ctx); }
});
