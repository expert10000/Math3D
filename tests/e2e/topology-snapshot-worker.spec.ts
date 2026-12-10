import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Mesh topology runs in a real worker, cancels late output, and restores its captured snapshot", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await ctx.page.addInitScript(`(() => {
      const NativeWorker = window.Worker;
      const stats = window.__topologyWorkerTest = { starts: 0, terminations: 0, lateDelivered: 0, queued: 0, hold: true };
      window.Worker = class extends NativeWorker {
        constructor(url, options) { super(url, options); this.topologyJob = String(url).includes('topologySnapshotWorker'); this.handlers = new Map(); if (this.topologyJob) stats.starts++; }
        addEventListener(type, handler, options) {
          if (this.topologyJob && type === 'message' && stats.hold) {
            const delayed = event => { stats.queued++; setTimeout(() => { stats.lateDelivered++; typeof handler === 'function' ? handler.call(this, event) : handler.handleEvent(event); }, 1500); };
            this.handlers.set(handler, delayed); return super.addEventListener(type, delayed, options);
          }
          return super.addEventListener(type, handler, options);
        }
        removeEventListener(type, handler, options) { return super.removeEventListener(type, this.handlers.get(handler) || handler, options); }
        terminate() { if (this.topologyJob) stats.terminations++; return super.terminate(); }
      };
    })();`);
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-mesh").click();
    await ctx.page.getByRole("button", { name: "Mesh tools", exact: true }).first().click();
    await ctx.page.getByTestId("mesh-workspace-source-summary").getByRole("button", { name: "+ Add" }).click();
    await ctx.page.getByTestId("mesh-workspace-open-mesh-file").locator('input[type="file"]').setInputFiles(resolve("tests/assets/meshes/basic/01_tetrahedron.obj"));
    await ctx.page.getByTestId("workspace-nav-topology").click();
    const run = ctx.page.getByTestId("topology-analyze-current-mesh");
    await expect(run).toContainText("4 V / 4 F");
    await run.click();
    await expect(ctx.page.getByTestId("topology-adapter-progress")).toBeVisible();
    // Wait until a real result is queued for delayed delivery, then cancel it.
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyWorkerTest.queued)).toBe(1);
    await ctx.page.getByTestId("topology-cancel-snapshot-analysis").click();
    await expect(ctx.page.getByTestId("topology-adapter-job-notice")).toContainText("cancelled");
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyWorkerTest.terminations)).toBe(1);
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyWorkerTest.lateDelivered)).toBe(1);
    await expect(ctx.page.getByTestId("topology-adapter-result")).toHaveCount(0);

    await ctx.page.evaluate(() => { (window as any).__topologyWorkerTest.hold = false; });
    await run.click();
    await expect(ctx.page.getByTestId("topology-adapter-result")).toContainText("Mesh · ACCEPTED · read-only");
    await expect(ctx.page.getByTestId("topology-adapter-homology")).toContainText("H2 ≅ Z");
    await expect(ctx.page.getByTestId("topology-mesh-snapshot-status")).toContainText("CURRENT · result current");
    await ctx.page.getByTestId("workspace-nav-mesh").click();
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await expect(ctx.page.getByTestId("topology-adapter-result")).toContainText("Mesh · ACCEPTED · read-only");
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyWorkerTest.starts)).toBeGreaterThanOrEqual(3);
  } finally { await closeSurfaceApp(ctx); }
});
