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
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-panel-scene").click();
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
    await atlas.getByRole("button", { name: "Fit map" }).click();
    await expect(atlas.getByRole("button", { name: "Fit map" })).toHaveAttribute("aria-pressed", "true");
    const fitBounds = await atlas.getByTestId("geometry-atlas-map").evaluate((map) => {
      const viewport = map.getBoundingClientRect();
      return [...map.querySelectorAll(".geometry-atlas-card")].every((card) => {
        const box = card.getBoundingClientRect();
        return box.left >= viewport.left - 1 && box.right <= viewport.right + 1
          && box.top >= viewport.top - 1 && box.bottom <= viewport.bottom + 1;
      });
    });
    expect(fitBounds).toBe(true);
    const fitCenterOffset = await atlas.getByTestId("geometry-atlas-map").evaluate((map) => {
      const viewport = map.getBoundingClientRect();
      const stage = map.querySelector(".geometry-atlas-map-stage")!.getBoundingClientRect();
      return Math.abs((stage.left + stage.right) / 2 - (viewport.left + viewport.right) / 2);
    });
    expect(fitCenterOffset).toBeLessThan(2);
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-fit-map.png"), fullPage: true });
    const fitZoom = await atlas.locator('output[aria-label="Map zoom"]').textContent();
    await atlas.getByRole("button", { name: "Zoom in" }).click();
    await expect(atlas.getByRole("button", { name: "Fit map" })).toHaveAttribute("aria-pressed", "false");
    expect(await atlas.locator('output[aria-label="Map zoom"]').textContent()).not.toBe(fitZoom);
    await atlas.getByRole("button", { name: "Zoom out" }).click();
    await atlas.getByRole("button", { name: "100%" }).click();
    await expect(atlas.locator('output[aria-label="Map zoom"]')).toHaveText("100%");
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
    await atlas.getByRole("button", { name: "Map", exact: true }).click();
    await atlas.getByRole("button", { name: "Fit map" }).click();
    await expect(atlas.getByTestId("geometry-atlas-map")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-phone-fit.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Compare", exact: true }).click();
    await expect(atlas.getByTestId("geometry-atlas-compare")).toBeVisible();
    const phoneBounds = await page.evaluate(() => ({
      detailBottom: document.querySelector('[data-testid="geometry-atlas-detail"]')!.getBoundingClientRect().bottom,
      dockTop: Math.max(...[...document.querySelectorAll("button")]
        .filter((button) => button.textContent?.trim() === "Viewer")
        .map((button) => button.getBoundingClientRect().top)),
    }));
    expect(phoneBounds.detailBottom).toBeLessThan(phoneBounds.dockTop);
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-phone-compare.png"), fullPage: true });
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
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-panel-object").click();
    const products = page.getByTestId("geometry-derived-products").first();
    await products.getByRole("button", { name: "Generate hull mesh" }).click();
    await expect(products).toContainText("ready");
    await page.getByTestId("geometry-object-param-width").fill("3");
    await expect(products).toContainText("stale");
    await page.getByTestId("geometry-professional-panel-scene").click();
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
    await atlas.getByRole("button", { name: "Show downstream" }).click();
    await expect(atlas.getByTestId("geometry-atlas-impact-summary")).toContainText("stale");
    await expect(mesh).toHaveAttribute("data-impact", "downstream");
    await atlas.getByRole("button", { name: "Fit map" }).click();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-impact.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Compare", exact: true }).click();
    const compare = atlas.getByTestId("geometry-atlas-compare");
    await expect(compare).toContainText("RECORDED INPUT");
    await expect(compare).toContainText("CURRENT SOURCE");
    await expect(compare).toContainText("Latest captured edit");
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-revisions.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Triage", exact: true }).click();
    const triage = atlas.getByTestId("geometry-atlas-triage");
    await expect(triage).toContainText("Regenerate one result at a time");
    await expect(triage.getByRole("button", { name: "Stale 2" })).toBeVisible();
    await triage.getByRole("button", { name: "Frozen 0" }).click();
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toBeDisabled();
    await expect(triage).toContainText("No frozen downstream results");
    await triage.getByRole("button", { name: "Broken 0" }).click();
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toBeDisabled();
    await triage.getByRole("button", { name: "Stale 2" }).click();
    await expect(triage).toContainText("Will update:");
    await expect(triage).toContainText("Why:");
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-triage.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toBeVisible();
    await expect(atlas.getByTestId("geometry-atlas-detail")).toHaveCount(0);
    const phoneQueueBounds = await triage.evaluate((panel) => ({
      panelBottom: panel.getBoundingClientRect().bottom,
      actionBottom: panel.querySelector('[data-testid="geometry-atlas-regenerate-next"]')!.getBoundingClientRect().bottom,
    }));
    expect(phoneQueueBounds.actionBottom).toBeLessThan(phoneQueueBounds.panelBottom);
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-triage-phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1680, height: 1400 });
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toContainText(/convex hull/i);
    await triage.getByTestId("geometry-atlas-regenerate-next").click();
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toHaveText("No regeneration steps");
    await expect(triage.getByTestId("geometry-atlas-regenerate-next")).toBeDisabled();
    await page.screenshot({ path: testInfo.outputPath("geometry-atlas-triage-resolved.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Map", exact: true }).click();
    await expect(mesh).toHaveAttribute("data-status", "current");
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});
