import { expect, test } from "@playwright/test";
import type { ElectronApplication } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { launchRepoElectron } from "./helpers/electronLauncher";

const repoRoot = path.resolve(__dirname, "..", "..");

test("Geometry Report presents analysis, full registry and portable evidence", async ({}, testInfo) => {
  const profileDir = mkdtempSync(path.join(os.tmpdir(), "math3d-geometry-report-"));
  let app: ElectronApplication | null = null;
  try {
    const env: Record<string, string | undefined> = {
      ...process.env, APPDATA: profileDir, LOCALAPPDATA: profileDir, ELECTRON_ENABLE_LOGGING: "1",
    };
    delete env.ELECTRON_RUN_AS_NODE;
    app = await launchRepoElectron({ args: ["."], cwd: repoRoot, env });
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.addInitScript(() => {
      (window as Window & { reportPrints?: number }).reportPrints = 0;
      window.print = () => { (window as Window & { reportPrints?: number }).reportPrints! += 1; };
    });
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"); });
    await page.reload();
    await page.setViewportSize({ width: 1680, height: 1200 });
    await page.getByRole("button", { name: "Geometry", exact: true }).first().click();
    if (await page.getByTestId("geometry-mode-workflow-expand").isVisible()) await page.getByTestId("geometry-mode-workflow-expand").click();
    await page.getByRole("button", { name: "Procedural", exact: true }).first().click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByRole("button", { name: "volume / area / centroid / bounds" }).click();
    await expect(page.getByTestId("geometry-analysis-active-result")).toContainText("Basic metrics");
    await page.getByTestId("geometry-run-exact-surface-analysis").click();
    await page.getByTestId("geometry-open-report").click();
    const report = page.getByTestId("geometry-report");
    await expect(report).toBeVisible();
    await expect(report).toContainText("Area");
    await expect(report).toContainText("Volume");
    await expect(report.getByTestId("geometry-report-section-surfaces")).toContainText("Principal curvature k1");
    await expect(report.getByTestId("geometry-report-section-surfaces")).toContainText("Gaussian curvature K");
    await report.getByTestId("geometry-report-section-topology").getByRole("button", { name: "Compute" }).click();
    await expect(report).toBeVisible();
    await expect(report.getByTestId("geometry-report-section-topology")).toContainText("Topology");
    await expect(report.getByTestId("geometry-report-section-topology").getByRole("button", { name: "Recompute" })).toBeVisible();
    for (const section of ["curves", "intrinsic", "comparison"] as const) {
      await report.getByRole("combobox", {name:"Surface basis"}).selectOption("preset");
      const group = report.getByTestId(`geometry-report-section-${section}`);
      await group.getByRole("button", { name: "Compute" }).click();
      await expect(group.locator('.geometry-report-result[data-status="current"]')).toBeVisible();
    }
    await expect(report.getByRole("tab", { name: /Registry/ })).toContainText(/Registry \(\d+\)/);
    await report.locator(".geometry-report-body").evaluate(element=>{element.scrollTop=0;});
    await page.screenshot({ path: testInfo.outputPath("geometry-report-desktop.png"), fullPage: true });

    await report.locator(".geometry-report-export > summary").click();
    await report.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.geometry.reports.v1") ?? "[]").length)).toBe(1);
    await report.getByRole("tab", { name: /Saved/ }).click();
    await expect(report.getByRole("heading",{name:"Saved reports",exact:true})).toBeVisible();
    await report.getByRole("tab", { name: "Analysis" }).click();
    await report.getByRole("button", { name: "JSON", exact: true }).click();
    await expect(report.getByRole("status")).toHaveText("JSON exported.");
    await report.getByRole("button", { name: "CSV", exact: true }).click();
    await expect(report.getByRole("status")).toHaveText("CSV exported.");
    await report.getByRole("button", { name: "Print", exact: true }).click();
    await expect.poll(() => page.evaluate(() => (window as Window & { reportPrints?: number }).reportPrints ?? 0)).toBe(1);
    await expect(report.locator(".geometry-report-print-viewer img")).toHaveAttribute("src", /^data:image\//);
    await page.emulateMedia({ media: "print" });
    await expect(report.getByTestId("geometry-report-section-surfaces")).toBeVisible();
    await expect(report.getByText("Feature coverage")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-report-print.png") });
    await page.emulateMedia({ media: "screen" });
    await report.locator(".geometry-report-export > summary").click();

    await report.getByRole("tab", { name: /Registry/ }).click();
    await expect(report.getByText("Geometry report", { exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-report-registry.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(report.getByRole("button", { name: "Close Geometry Report" })).toBeVisible();
    await expect(page.getByTestId("geometry-bottom-nav")).toBeHidden();
    await expect(page.getByTestId("app-status-bar")).toBeHidden();
    await report.getByRole("tab",{name:/Registry/}).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(report.getByRole("tab",{name:"Compare",exact:true})).toHaveAttribute("aria-selected","true");
    await report.getByRole("tab",{name:/Registry/}).click();
    await page.screenshot({ path: testInfo.outputPath("geometry-report-mobile.png"), fullPage: true });
    const registryLast = report.locator(".geometry-report-feature").last();
    await registryLast.scrollIntoViewIfNeeded();
    const registryBounds = await report.evaluate(panel => ({
      row: [...panel.querySelectorAll(".geometry-report-feature")].at(-1)?.getBoundingClientRect().bottom ?? 0,
      body: panel.querySelector(".geometry-report-body")?.getBoundingClientRect().bottom ?? 0,
    }));
    expect(registryBounds.row).toBeLessThanOrEqual(registryBounds.body + 1);
    await page.screenshot({ path: testInfo.outputPath("geometry-report-mobile-bottom.png"), fullPage: true });
    await report.getByRole("button", { name: "Close Geometry Report" }).click();
    await expect(report).toHaveCount(0);
    await expect(page.getByTestId("main-viewer")).toBeVisible();

    await page.setViewportSize({ width: 1680, height: 1200 });
    await page.getByRole("button", { name: "Gallery", exact: true }).first().click();
    await page.getByTestId("geometry-primary-library").click();
    await page.getByTestId("geometry-open-prepared-scene-5").click();
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByTestId("geometry-open-report").click();
    await expect(report.getByTestId("geometry-report-sources").locator(".geometry-report-source")).toHaveCount(5);
    await expect(report.getByRole("combobox", { name: "Scope" })).toHaveValue("scene");
    await report.getByRole("combobox", {name:"Surface basis"}).selectOption("object");
    await expect(report.locator(".geometry-report-summary > div").filter({ hasText: "Need attention" }).locator("strong")).toHaveText("0");
    await page.screenshot({ path: testInfo.outputPath("geometry-report-five-objects.png"), fullPage: true });
    await report.getByRole("tab", { name: "Lineage" }).click();
    await expect(report.locator(".geometry-report-lineage-group")).toHaveCount(5);
    await expect(report.locator(".geometry-report-lineage-group").first()).toContainText("source r0");
    await report.locator(".geometry-report-body").evaluate(element => { element.scrollTop = 120; });
    await page.screenshot({ path: testInfo.outputPath("geometry-report-five-object-lineage.png"), fullPage: true });
    await report.locator(".geometry-report-lineage-group").first().locator("summary").click();
    await expect(report.locator(".geometry-report-lineage-group").first().locator(".geometry-report-lineage").first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("geometry-report-expanded-lineage.png"), fullPage: true });
    await report.getByRole("tab", { name: "Analysis" }).click();
    await report.locator(".geometry-report-source").first().click();
    await expect(report.getByRole("combobox", { name: "Scope" })).toHaveValue("selected");
    await report.getByTestId("geometry-report-section-measurements").getByRole("button", { name: "Compute" }).click();
    await expect(report.getByTestId("geometry-report-section-measurements").getByRole("button", { name: "Recompute" })).toBeVisible();
    await expect(report.locator(".geometry-report-summary > div").filter({ hasText: "Current analyses" }).locator("strong")).toHaveText("1");
    await report.getByRole("combobox", { name: "Scope" }).selectOption("scene");
    await expect(report.getByTestId("geometry-report-sources").locator(".geometry-report-source")).toHaveCount(5);
    await report.getByRole("checkbox",{name:"Select all report objects"}).check();
    await report.getByRole("button",{name:"Run selected objects"}).click();
    await expect(report.getByRole("button",{name:"Cancel queue"})).toBeEnabled();
    await report.getByRole("button",{name:"Cancel queue"}).click();
    await expect(report.getByRole("status")).toContainText("cancelled");
    await report.getByRole("button",{name:"Run selected objects"}).click();
    await expect(report.getByRole("button",{name:"Cancel queue"})).toBeDisabled({timeout:60000});
    await expect(report.locator('.geometry-report-queue li[data-status="complete"]')).toHaveCount(14);
    await expect(report.locator('.geometry-report-queue li[data-status="failed"]')).toHaveCount(1);
    await expect(report.getByRole("status")).toContainText("14 completed; 1 failed");
    await report.locator(".geometry-report-body").evaluate(element=>{element.scrollTop=0;});
    await page.screenshot({path:testInfo.outputPath("geometry-report-scene-queue.png"),fullPage:true});
    const sphere=report.locator(".geometry-report-source").filter({hasText:"Teal sphere"});
    await sphere.click();
    await expect(report.getByTestId("geometry-report-section-surfaces")).toContainText("Selected object · exact chart");
    await report.locator(".geometry-report-export > summary").click();
    await report.getByRole("button",{name:"Save",exact:true}).click();
    await report.getByRole("button",{name:"Close Geometry Report"}).click();
    await page.getByTestId("geometry-professional-panel-object").click();
    const radius=page.getByTestId("geometry-object-param-radius");
    const priorRadius=Number(await radius.inputValue());
    await radius.fill(String(priorRadius*2));
    await page.getByTestId("geometry-professional-panel-analysis").click();
    await page.getByTestId("geometry-open-report").click();
    await report.getByTestId("geometry-report-section-measurements").getByRole("button",{name:"Recompute"}).click();
    await expect(report.getByRole("button",{name:"Cancel queue"})).toBeDisabled({timeout:30000});
    await report.getByRole("tab",{name:"Compare",exact:true}).click();
    await expect(report.getByTestId("geometry-report-deltas")).toBeVisible();
    const areaChange=report.getByTestId("geometry-report-deltas").getByRole("row",{name:/^Teal sphere Area ·/});
    await expect(areaChange).toContainText("300.00%");
    await report.locator(".geometry-report-body").evaluate(element=>{element.scrollTop=0;});
    await page.screenshot({path:testInfo.outputPath("geometry-report-comparison.png"),fullPage:true});
    await report.getByRole("button",{name:"Expand report workspace"}).click();
    await expect(page.getByTestId("main-viewer")).toHaveAttribute("data-report-expanded","true");
    const divider=report.getByRole("separator",{name:"Resize report"});
    await divider.focus();await page.keyboard.press("ArrowLeft");
    await expect(divider).toHaveAttribute("aria-valuenow","54");
    await report.getByRole("button",{name:"Restore report workspace"}).click();
    await report.getByRole("tab",{name:"Lineage",exact:true}).click();
    await report.getByRole("button",{name:"Open Atlas",exact:true}).click();
    const atlas=page.getByTestId("geometry-construction-lineage-atlas");
    await atlas.getByRole("button",{name:"Expand Atlas",exact:true}).click();
    await expect(atlas).toHaveClass(/geometry-atlas-expanded/);
    await page.screenshot({path:testInfo.outputPath("geometry-atlas-expanded-workspace.png"),fullPage:true});
    await atlas.getByRole("button",{name:"Restore Atlas",exact:true}).click();
  } finally {
    if (app) await app.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
});
