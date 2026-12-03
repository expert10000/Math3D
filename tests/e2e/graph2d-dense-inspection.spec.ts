import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";

async function frameIntervals(page: Page, action: () => Promise<void>) {
  const recording = page.evaluate(() => new Promise<number[]>(resolve => {
    const frames: number[] = [], started = performance.now();
    let previous = 0;
    const frame = (time: number) => {
      if (previous) frames.push(time - previous);
      previous = time;
      if (time - started < 1600) requestAnimationFrame(frame);
      else resolve(frames);
    };
    requestAnimationFrame(frame);
  }));
  await action();
  const frames = await recording;
  const sorted = frames.slice().sort((a, b) => a - b);
  return { count: sorted.length, p95: sorted[Math.floor(sorted.length * .95)] ?? Infinity };
}

test("dense Graph scene measures hover and pan frame cadence", async ({}, info) => {
  test.setTimeout(180_000);
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click();
    for (let i = 0; i < 12; i += 1) {
      await openGraphType(page, "Parametric");
      await graphEditor(page).getByLabel("Parametric name").fill(`Dense path ${i + 1}`);
      await graphEditor(page).getByLabel("Parametric x expression").fill("t");
      await graphEditor(page).getByLabel("Parametric y expression").fill(`sin(t+${(i / 4).toFixed(2)})`);
      await saveGraphEditor(page);
    }
    await expect(page.locator('[data-graph2d-path^="parametric_"]')).toHaveCount(12);
    const plot = page.getByTestId("graph2d-plot"), box = await plot.boundingBox();
    if (!box) throw new Error("Plot bounds unavailable");
    const y = box.y + box.height * .53;
    const hover = await frameIntervals(page, () => page.mouse.move(box.x + box.width * .8, y, { steps: 80 }));
    await page.screenshot({ path: info.outputPath("graph-dense-hover.png") });
    await page.mouse.move(box.x + box.width * .5, y);
    await page.mouse.down();
    const pan = await frameIntervals(page, () => page.mouse.move(box.x + box.width * .7, y + 80, { steps: 80 }));
    await page.mouse.up();
    console.info(`Graph dense scene (12 paths): hover rAF p95 ${hover.p95.toFixed(1)} ms (${hover.count} frames); pan rAF p95 ${pan.p95.toFixed(1)} ms (${pan.count} frames)`);
    expect(hover.count).toBeGreaterThan(20);
    expect(pan.count).toBeGreaterThan(20);
    expect(hover.p95).toBeLessThan(100);
    expect(pan.p95).toBeLessThan(120);
    const hoverCommit = await page.getByTestId("main-viewer").evaluate(async element => {
      const box = element.getBoundingClientRect(), elapsed: number[] = [];
      for (let i = 0; i < 20; i++) {
        const start = performance.now();
        element.dispatchEvent(new PointerEvent("pointermove", { bubbles: true,
          clientX: box.x + box.width * (.3 + i / 80), clientY: box.y + box.height * .6, pointerType: "mouse" }));
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        elapsed.push(performance.now() - start);
      }
      return elapsed.sort((a, b) => a - b)[18]!;
    });
    expect(hoverCommit).toBeLessThan(150);
    await info.attach("graph-performance.json", { body: JSON.stringify({ fixture: "12 parametric paths", viewport: "1440x900",
      hoverRafP95Ms: hover.p95, panRafP95Ms: pan.p95, eventToTwoRafP95Ms: hoverCommit }), contentType: "application/json" });
  } finally { await closeSurfaceApp(app); }
});
