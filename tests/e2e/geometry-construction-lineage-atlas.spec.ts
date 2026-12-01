import { expect, test } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { launchRepoElectron } from "./helpers/electronLauncher";

const repoRoot = path.resolve(__dirname, "..", "..");

test("Geometry Atlas links scene selection, Inspector, keyboard map and responsive viewer", async ({}, testInfo) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-geometry-atlas-"));
  let app: ElectronApplication | null = null;
  try {
    const env: Record<string, string | undefined> = {
      ...process.env, APPDATA: profileDir, LOCALAPPDATA: profileDir, ELECTRON_ENABLE_LOGGING: "1",
    };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await launchRepoElectron({ args: ["."], cwd: repoRoot, env });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"); });
    await page.reload();
    await page.getByRole("button", { name: "Geometry", exact: true }).first().click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-tool-navigate").click();
    await page.getByTestId("geometry-open-atlas").click();
    await page.setViewportSize({ width: 1680, height: 1400 });
    const atlas = page.getByTestId("geometry-construction-lineage-atlas");
    await expect(atlas).toBeVisible();
    await expect(page.getByTestId("main-viewer")).toBeVisible();
    const source = atlas.locator('.geometry-atlas-card[data-testid^="geometry-atlas-node-object:"]').first();
    await expect(source).toBeVisible();
    await source.click();
    await expect(source).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("geometry-right-panel")).toBeVisible();
    await expect(atlas.getByTestId("geometry-atlas-detail")).toContainText("source");
    await source.press("ArrowRight");
    await page.getByRole("button", { name: "Left", exact: true }).click();
    await atlas.getByRole("button", { name: "Map", exact: true }).click();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 3830, height: 2068 });
    await atlas.getByRole("button", { name: /Live section curve/ }).first().click();
    const bounds = await page.evaluate(() => {
      const card = document.querySelector('.geometry-atlas-map-scroll .geometry-atlas-card[aria-pressed="true"]')?.getBoundingClientRect();
      const map = document.querySelector('[data-testid="geometry-atlas-map"]')?.getBoundingClientRect();
      const detail = document.querySelector('[data-testid="geometry-atlas-detail"]')?.getBoundingClientRect();
      const status = document.querySelector('[data-testid="app-status-bar"]')?.getBoundingClientRect();
      return { card: card && { top: card.top, bottom: card.bottom },
        map: map && { top: map.top, bottom: map.bottom },
        detailBottom: detail?.bottom, statusTop: status?.top };
    });
    expect(bounds.card).not.toBeNull();
    expect(bounds.map).not.toBeNull();
    expect(bounds.card!.top).toBeGreaterThanOrEqual(bounds.map!.top);
    expect(bounds.card!.bottom).toBeLessThanOrEqual(bounds.map!.bottom);
    expect(bounds.detailBottom).toBeLessThan(bounds.statusTop!);
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-large.png"), fullPage: true });
    await atlas.getByTestId("geometry-atlas-map").evaluate((element) => { element.scrollTop = element.scrollHeight; });
    await source.evaluate((element) => (element as HTMLButtonElement).click());
    await expect(source).toHaveAttribute("aria-pressed", "true");
    const sourceInView = await page.evaluate(() => {
      const sourceCard = document.querySelector('.geometry-atlas-map-scroll .geometry-atlas-card[aria-pressed="true"]')?.getBoundingClientRect();
      const map = document.querySelector('[data-testid="geometry-atlas-map"]')?.getBoundingClientRect();
      return !!sourceCard && !!map && sourceCard.top >= map.top && sourceCard.bottom <= map.bottom;
    });
    expect(sourceInView).toBe(true);
    const unselectedCard = atlas.locator('.geometry-atlas-card[aria-pressed="false"]').first();
    await unselectedCard.hover();
    await expect(unselectedCard).toHaveCSS("background-color", "rgb(45, 72, 99)");
    await atlas.getByRole("button", { name: "List", exact: true }).click();
    await expect(atlas.getByTestId("geometry-atlas-list")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect(atlas).toBeVisible();
    await expect(atlas.getByRole("button", { name: "Viewer", exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-phone.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Viewer", exact: true }).click();
    await expect(atlas).toHaveCount(0);
    await expect(page.getByTestId("main-viewer")).toBeVisible();
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test("Geometry Atlas explains and regenerates a stale derived Mesh", async ({}, testInfo) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-geometry-atlas-stale-"));
  let app: ElectronApplication | null = null;
  try {
    const env: Record<string, string | undefined> = {
      ...process.env, APPDATA: profileDir, LOCALAPPDATA: profileDir, ELECTRON_ENABLE_LOGGING: "1",
    };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await launchRepoElectron({ args: ["."], cwd: repoRoot, env });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"); });
    await page.reload();
    await page.getByRole("button", { name: "Geometry", exact: true }).first().click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-panel-object").click();
    const products = page.getByTestId("geometry-derived-products").first();
    await products.getByRole("button", { name: "Generate hull mesh" }).click();
    await expect(products).toContainText("ready");
    await page.getByTestId("geometry-object-param-width").fill("3");
    await expect(products).toContainText("stale");
    await page.getByTestId("geometry-professional-tool-navigate").click();
    await page.getByTestId("geometry-open-atlas").click();
    await page.setViewportSize({ width: 1680, height: 1400 });
    await page.getByRole("button", { name: "Left", exact: true }).click();
    const atlas = page.getByTestId("geometry-construction-lineage-atlas");
    const mesh = atlas.locator('.geometry-atlas-card[data-testid^="geometry-atlas-node-mesh-relation:"]').first();
    await expect(mesh).toBeVisible();
    await mesh.click();
    await expect(mesh).toHaveAttribute("data-status", "stale");
    await expect(atlas.getByTestId("geometry-atlas-detail")).toContainText("source revision");
    await expect(atlas.getByRole("button", { name: "Regenerate", exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-stale-mesh.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Regenerate", exact: true }).click();
    await expect(mesh).toHaveAttribute("data-status", "current");
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});
