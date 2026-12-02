import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";

test("an added phase portrait shows its own nearby-orbit hover readout", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByLabel("Quick graph examples").getByRole("button", { name: /Sine and cosine/ }).click();
    await openGraphType(page, "Phase portrait");
    await saveGraphEditor(page);
    const seed = page.locator("[data-graph2d-phase-seed]").first();
    await expect(seed).toBeVisible();
    const box = await seed.boundingBox();
    if (!box) throw new Error("Phase orbit seed is unavailable");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    const hover = page.getByTestId("graph2d-hover-values");
    await expect(hover).toContainText("Sine");
    await expect(hover).toContainText("Cosine");
    await expect(hover.getByTestId("graph2d-phase-hover")).toContainText("Phase portrait");
    await expect(hover.getByTestId("graph2d-phase-hover")).toContainText("Nearest plotted orbit");
    await expect(page.getByTestId("graph2d-phase-hover-marker")).toBeVisible();
    await page.screenshot({ path: info.outputPath("graph-added-phase-orbit-hover.png") });
    await hover.getByRole("button", { name: "Pin branch 1" }).click();
    await expect(page.getByTestId("graph2d-probes").first()).toContainText("Saved probes (1/8)");
    await expect(page.getByTestId("graph2d-probes").first()).toContainText("orbit 1");
    await page.screenshot({ path: info.outputPath("graph-phase-orbit-pinned.png") });
    await page.locator(".graph2d-toolbar-menu > summary").click();
    await page.locator(".graph2d-toolbar-menu").getByRole("button", { name: "Export", exact: true }).click();
    const exportDialog = page.getByTestId("graph2d-export");
    await exportDialog.getByLabel("Include verified saved probes in exported figures and tables").check();
    await expect(exportDialog.getByRole("status")).toContainText("Ready");
    await exportDialog.getByText("Source and diagnostics").click();
    await expect(exportDialog).toContainText('"savedProbes"');
    const metadata = JSON.parse((await exportDialog.locator("details pre").textContent())!);
    expect(metadata.savedProbes).toHaveLength(1);
    await page.screenshot({ path: info.outputPath("graph-opt-in-probe-export.png") });
  } finally { await closeSurfaceApp(app); }
});
