import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("diagram and Algebra previews discard delayed old sources and support cancellation/retry", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await ctx.page.addInitScript(`(() => {
      const NativeWorker = window.Worker;
      const stats = window.__topologyPreviewTest = { starts: 0, terminations: 0, queued: 0, delivered: 0, hold: false };
      window.Worker = class extends NativeWorker {
        constructor(url, options) { super(url, options); this.preview = String(url).includes('topologyPreviewWorker'); this.handlers = new Map(); if (this.preview) stats.starts++; }
        addEventListener(type, handler, options) {
          if (this.preview && type === 'message' && stats.hold) {
            const delayed = event => { stats.queued++; setTimeout(() => { stats.delivered++; typeof handler === 'function' ? handler.call(this, event) : handler.handleEvent(event); }, 2000); };
            this.handlers.set(handler, delayed); return super.addEventListener(type, delayed, options);
          }
          return super.addEventListener(type, handler, options);
        }
        removeEventListener(type, handler, options) { return super.removeEventListener(type, this.handlers.get(handler) || handler, options); }
        terminate() { if (this.preview) stats.terminations++; return super.terminate(); }
      };
    })();`);
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await expect(ctx.page.getByTestId("topology-preset-card-projective_plane")).toBeVisible();
    await ctx.page.evaluate(() => { (window as any).__topologyPreviewTest.hold = true; });
    await ctx.page.getByTestId("topology-preset-card-projective_plane").click();
    await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
    await expect(ctx.page.getByTestId("topology-algebra-view")).toHaveCount(0);
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyPreviewTest.queued)).toBe(1);
    await ctx.page.getByRole("button", { name: "Cancel preview", exact: true }).first().click();
    await expect(ctx.page.getByTestId("topology-preview-status").first()).toContainText("cancelled");
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyPreviewTest.delivered)).toBe(1);
    await expect(ctx.page.getByTestId("topology-algebra-view")).toHaveCount(0);
    await ctx.page.evaluate(() => { (window as any).__topologyPreviewTest.hold = false; });
    await ctx.page.getByRole("button", { name: "Retry preview", exact: true }).first().click();
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 1, 1");

    await ctx.page.evaluate(() => { (window as any).__topologyPreviewTest.hold = true; });
    await ctx.page.getByTestId("topology-preset-card-dunce_cap").click();
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyPreviewTest.queued)).toBe(2);
    await ctx.page.evaluate(() => { (window as any).__topologyPreviewTest.hold = false; });
    await ctx.page.getByTestId("topology-preset-card-torus_square").click();
    await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 2, 1");
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyPreviewTest.delivered)).toBe(2);
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 2, 1");
    await expect.poll(() => ctx.page.evaluate(() => (window as any).__topologyPreviewTest.terminations)).toBeGreaterThanOrEqual(5);
  } finally { await closeSurfaceApp(ctx); }
});
