import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test.describe("Volume v1 acceptance", () => {
  test("segmentation withholds old measurements and exports source-qualified evidence", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      await ctx.page.getByTestId("shared-inspector-tab-analysis").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await inspector.getByLabel("Analysis view").selectOption("segmentation");
      const card = inspector.getByTestId("volume-segmentation-card");
      await card.getByTestId("volume-segmentation-preview").click();
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("preview");
      await card.getByTestId("volume-segmentation-apply").click();
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("current");
      await card.getByLabel("Volume segmentation threshold").fill("0.5");
      await expect(card.getByTestId("volume-segmentation-status")).toContainText("stale");
      await expect(card).toContainText(/Labels\s*withheld/);
      const target = test.info().outputPath("segmentation-evidence.json");
      await ctx.app.evaluate(({ session }, file) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(file)), target);
      await card.getByRole("button", { name: "Export JSON" }).click();
      await expect.poll(async () => { try { return JSON.parse(await readFile(target, "utf8")).publication.assessment.status; } catch { return null; } }).toBe("withheld");
      const report = JSON.parse(await readFile(target, "utf8"));
      expect(report.publication.assessment.status).toBe("withheld");
      expect(report.regions).toBeNull();
      expect(JSON.stringify(report)).not.toContain('"data"');
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });
  test("Volume persistence is reachable, compact and restores responsive workspace state", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await expect(inspector).toBeVisible();
      await expect(inspector.getByTestId("volume-kernel-document")).toContainText("revision 1");
      await ctx.page.getByTestId("shared-inspector-tab-history").click();
      const history = inspector.getByTestId("volume-history-card");
      await expect(history).toContainText("Workspace undo / redo");
      await history.getByTestId("volume-save-workspace").click();
      await expect(history).toContainText("dense payloads remain external or managed");
      const saved = await ctx.page.evaluate(() => localStorage.getItem("math3d.volume.workspace.v1"));
      expect(saved).toContain('"kind":"math3d-volume-workspace"');
      expect(saved).toContain('"format":"math3d.volume-document"');
      expect(saved).not.toContain('"scalars"');

      const controls = ctx.page.getByTestId("volume-detailed-controls");
      await controls.getByRole("button", { name: "3D", exact: true }).click();
      await history.getByTestId("volume-restore-workspace").click();
      await expect(ctx.page.getByTestId("volume-slice-grid")).toHaveAttribute("data-volume-layout", "quad");
      // Restore must regenerate the same sampled field, not only the pane layout.
      await history.getByTestId("volume-save-workspace").click();
      const restored = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      expect(restored.volume.spatial).toEqual(JSON.parse(saved!).volume.spatial);
      expect(restored.volume.provenance.sampledGridFingerprint).toBe(JSON.parse(saved!).volume.provenance.sampledGridFingerprint);
      await controls.getByLabel("Centering").selectOption("cell");
      await controls.getByTestId("volume-apply-sampling").click();
      await history.getByTestId("volume-save-workspace").click();
      const cell = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      await history.getByTestId("volume-restore-workspace").click();
      await history.getByTestId("volume-save-workspace").click();
      const restoredCell = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1")!));
      expect(restoredCell.volume.spatial).toEqual(cell.volume.spatial);
      expect(restoredCell.volume.provenance.sampledGridFingerprint).toBe(cell.volume.provenance.sampledGridFingerprint);


      for (const viewport of [{ width: 900, height: 1180 }, { width: 390, height: 844 }]) {
        await ctx.page.setViewportSize(viewport);
        await ctx.page.waitForTimeout(500);
        const compactInspectorButton = ctx.page.getByRole("button", { name: "Inspector", exact: true }).last();
        await expect(compactInspectorButton).toBeVisible();
        if (!(await inspector.isVisible())) await compactInspectorButton.click();
        await expect(ctx.page.getByTestId("volume-inspector")).toBeVisible();
        await expect(history.getByRole("button", { name: "Save workspace" })).toBeEnabled();
      }
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });

  test("GK15 extraction exposes current and snapshot lineage without saving voxel buffers", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-volume").click();
      const inspector = ctx.page.getByTestId("volume-inspector");
      await ctx.page.getByTestId("volume-detailed-controls").getByTestId("volume-apply-isosurface").click();
      await ctx.page.getByTestId("shared-inspector-tab-geometry").click();
      await inspector.getByLabel("Geometry view").selectOption("derived");
      const current = inspector.getByTestId("volume-derived-result-current");
      await expect(current).toBeVisible();
      await expect(current.getByTestId("volume-derived-kernel-lineage")).toContainText("Kernel lineage: current");
      await current.getByRole("button", { name: "Bake snapshot" }).click();
      await expect(inspector.getByTestId("volume-derived-result-snapshot").getByTestId("volume-derived-kernel-lineage")).toContainText("Kernel lineage: snapshot");
      await current.getByTestId("volume-derived-open-analysis").click();
      await expect(ctx.page.getByTestId("volume-handoff-return")).toBeVisible();
      // Mesh analysis can outlast Playwright's normal click wait; assert the return action independently.
      await ctx.page.getByTestId("volume-handoff-return").evaluate((button: HTMLButtonElement) => button.click());
      await expect(ctx.page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
      const controls = ctx.page.getByTestId("volume-detailed-controls");
      await controls.getByLabel("Volume dim Ny").fill("63");
      await controls.getByTestId("volume-apply-sampling").click();
      await ctx.page.getByTestId("shared-inspector-tab-geometry").click();
      await inspector.getByLabel("Geometry view").selectOption("derived");
      const stale = inspector.getByTestId("volume-derived-result-stale");
      await expect(stale).toContainText("Metrics withheld");
      await expect(stale.getByText("Mesh", { exact: true })).toHaveCount(0);
      await expect(stale.getByTestId("volume-derived-send-mesh")).toBeDisabled();
      await expect(inspector.getByTestId("volume-derived-result-snapshot").getByTestId("volume-derived-send-mesh")).toBeEnabled();
      await ctx.page.getByTestId("shared-inspector-tab-history").click();
      await inspector.getByTestId("volume-save-workspace").click();
      const saved = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.volume.workspace.v1") ?? "{}"));
      expect(saved.extractions).toHaveLength(2);
      const relations = saved.extractions[0].relations;
      expect(relations).toEqual(expect.arrayContaining([
        expect.objectContaining({kind:"analysis-of",target:expect.objectContaining({type:"result"})}),
        expect.objectContaining({kind:"generated-by",target:expect.objectContaining({type:"artifact"})}),
        expect.objectContaining({kind:"derived-from",target:expect.objectContaining({type:"document"})}),
      ]));
      expect(new Set(relations.map((relation: {relationId:string}) => relation.relationId)).size).toBe(relations.length);
      for (const relation of relations) expect(relation.sources).toContainEqual(saved.extractions[0].source);
      expect(JSON.stringify(saved)).not.toContain('"scalars"');
    } finally {
      if (ctx) await closeSurfaceApp(ctx);
    }
  });
});
