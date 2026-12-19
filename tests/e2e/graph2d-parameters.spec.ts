import { expect, test } from "@playwright/test";
import { launchSurfaceApp, closeSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

test("GRA-N09 authors a derived parameter, previews dependencies, rejects a cycle and undoes one commit", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes");
    await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.locator("details.graph2d-toolbar-menu summary").click();
    await page.getByTestId("graph2d-parameters-open").click();
    const panel = page.getByTestId("graph2d-parameters");
    await panel.getByRole("button", { name: "Configure a", exact: true }).click();
    await panel.getByRole("button", { name: "Save parameter", exact: true }).click();
    await panel.getByRole("button", { name: "Add expression parameter", exact: true }).click();
    await panel.getByLabel("Expression parameter name").fill("c");
    await panel.getByLabel("Parameter expression", { exact: true }).fill("2*a+1");
    await panel.getByRole("button", { name: "Save expression", exact: true }).click();
    const derived = panel.getByLabel("Parameter c", { exact: true });
    await expect(derived).toContainText("c = 5");
    await panel.getByLabel("Analyze settled preview frames").check();
    await panel.getByLabel("a preview value", { exact: true }).fill("3");
    await expect(derived).toContainText("c = 7");
    const previewAnalysis = page.getByLabel("Graph inspector").getByTestId("graph2d-preview-analysis");
    await expect(previewAnalysis.getByText("Transient frame analysis")).toBeVisible();
    await expect(previewAnalysis.getByTestId("graph2d-critical-scan-status")).toContainText("evaluations");
    await expect(previewAnalysis.getByRole("button", { name: "Export results" })).toHaveCount(0);
    const frameHash = await previewAnalysis.getByTestId("graph2d-critical-points").getAttribute("data-source-hash");
    await panel.getByLabel("a preview value", { exact: true }).fill("4");
    await expect.poll(() => previewAnalysis.getByTestId("graph2d-critical-points").getAttribute("data-source-hash")).not.toBe(frameHash);
    await panel.getByRole("button", { name: "Cancel preview", exact: true }).click();
    await expect(derived).toContainText("c = 5");
    await expect(previewAnalysis).toHaveCount(0);
    await panel.getByLabel("a preview value", { exact: true }).fill("3");
    await panel.getByRole("button", { name: "Apply preview value", exact: true }).click();
    await expect(derived).toContainText("c = 7");
    await page.getByTestId("main-viewer").focus(); await page.keyboard.press("Control+z");
    await expect(derived).toContainText("c = 5");
    await panel.getByRole("button", { name: "Add expression parameter", exact: true }).click();
    await panel.getByLabel("Expression parameter name").fill("d");
    await panel.getByLabel("Parameter expression", { exact: true }).fill("c+1");
    await panel.getByRole("button", { name: "Save expression", exact: true }).click();
    await panel.getByRole("button", { name: "Edit expression c", exact: true }).click();
    await panel.getByLabel("Parameter expression", { exact: true }).fill("d+1");
    await panel.getByRole("button", { name: "Save expression", exact: true }).click();
    await expect(panel.getByRole("status").last()).toContainText("cycle");
    await expect(derived).toContainText("c = 5");
    await panel.getByRole("button", { name: "Cancel expression", exact: true }).click();
    const curve = page.locator('[data-graph2d-path="function_2"]');
    const beforeCurve = await curve.getAttribute("d");
    await panel.getByRole("button", { name: "Make b derived", exact: true }).click();
    await panel.getByLabel("Parameter expression", { exact: true }).fill("a+1");
    await panel.getByRole("button", { name: "Save expression", exact: true }).click();
    await expect(panel.getByLabel("Parameter b", { exact: true })).toContainText("b = 3");
    await expect.poll(() => curve.getAttribute("d")).not.toBe(beforeCurve);
  } finally { await closeSurfaceApp(app); }
});

test("G2D38 Electron parameter preview, command history, deterministic playback and local frame export", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page); await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes"); await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    await page.locator("details.graph2d-toolbar-menu summary").click();
    await page.getByTestId("graph2d-parameters-open").click(); const panel = page.getByTestId("graph2d-parameters");
    await panel.getByRole("button", { name: "Configure a", exact: true }).click(); await panel.getByLabel("Parameter unit", { exact: true }).fill("ratio");
    await panel.getByRole("button", { name: "Save parameter", exact: true }).click();
    const value = panel.getByLabel("a preview value", { exact: true }), before = await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"));
    await value.fill("3"); await expect(page.getByTestId("graph2d-update-status")).toContainText("not saved");
    expect(await page.evaluate(() => localStorage.getItem("math3d.mixed-workspace.v1"))).toBe(before);
    await panel.getByRole("button", { name: "Apply preview value", exact: true }).click(); await expect(value).toHaveValue("3");
    await page.getByTestId("main-viewer").focus(); await page.keyboard.press("Control+z"); await expect(value).toHaveValue("2");
    await page.keyboard.press("Control+y"); await expect(value).toHaveValue("3");
    await panel.getByRole("button", { name: "Make b derived", exact: true }).click();
    await panel.getByLabel("Parameter expression", { exact: true }).fill("2*a+1");
    await panel.getByRole("button", { name: "Save expression", exact: true }).click();
    await expect(panel.getByLabel("Parameter b", { exact: true })).toContainText("b = 7");
    await panel.getByLabel("Animation from", { exact: true }).fill("-1"); await panel.getByLabel("Animation to", { exact: true }).fill("1");
    await panel.getByLabel("Animation frames", { exact: true }).fill("3");
    await panel.getByRole("button", { name: "Play animation", exact: true }).click(); await expect(panel).toContainText("Frame 3 / 3");
    await expect(panel.getByRole("button", { name: "Play animation", exact: true })).toBeEnabled(); await expect(value).toHaveValue("1");
    await panel.getByRole("button", { name: "Prepare frame export", exact: true }).click(); await expect(panel.getByRole("button", { name: "Download frame report", exact: true })).toBeEnabled();
    for (const format of ["html", "csv"]) {
      const path = resolve(info.outputPath(`frames.${format}`));
      await app.app.evaluate(({ session }, path) => session.defaultSession.once("will-download", (_event, item) => item.setSavePath(path)), path);
      await panel.getByRole("button", { name: format === "html" ? "Download frame report" : "Download frame manifest", exact: true }).click();
      await expect.poll(() => existsSync(path) && readFileSync(path).length > 0).toBe(true);
      const text = readFileSync(path, "utf8"); expect(text).toContain("ratio"); expect(text).toContain("2*a+1");
      if (format === "html") expect(text.match(/<svg /g)).toHaveLength(3); else expect(text).toContain('"2","0.2","a","1"');
    }
    await panel.getByRole("button", { name: "Cancel preview", exact: true }).click(); await expect(value).toHaveValue("3");
    await page.screenshot({ path: info.outputPath("parameters-electron.png") });
  } finally { await closeSurfaceApp(app); }
});

test("G2D38 Electron retains curves throughout delayed pan and zoom resampling", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page; await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1440, 900);
    await page.getByTestId("workspace-nav-graphs").click(); await page.getByTestId("graph-gallery-open").click();
    await page.getByLabel("Search graphs").fill("Two slopes"); await page.getByRole("button", { name: "Open Two slopes", exact: true }).click();
    const status = page.getByTestId("graph2d-update-status");
    const plot = page.getByTestId("graph2d-plot");
    const curve = plot.locator('[data-graph2d-path="function_2"]');
    await expect(curve).toHaveAttribute("d", /[ML]/);
    await expect(status).not.toBeVisible();
    // Floating Graph controls can cover a fixed fraction of the viewer, especially on Windows.
    const { x, y } = await plot.evaluate(element => {
      const box = element.getBoundingClientRect();
      for (let y = box.bottom - 32; y > box.top + 24; y -= 24) {
        for (let x = box.left + 32; x < box.right - 64; x += 32) {
          if ([0, 5, 10, 15, 20].every(dx => element.contains(document.elementFromPoint(x + dx, y)))) return { x, y };
        }
      }
      throw Error("No unobstructed drag path in graph plot");
    });
    // Hold only scene sampling requests and let the actual worker finish after the assertions.
    await page.evaluate(() => {
      const post = Worker.prototype.postMessage;
      const waiting: Array<() => void> = [];
      Worker.prototype.postMessage = function(this: Worker, message: unknown, options?: Transferable[] | StructuredSerializeOptions) {
        const send = () => Reflect.apply(post, this, options === undefined ? [message] : [message, options]);
        if ((message as { request?: unknown } | null)?.request) waiting.push(send);
        else send();
      };
      window.addEventListener("release-graph-sampling", () => {
        Worker.prototype.postMessage = post;
        waiting.forEach(send => send());
      }, { once: true });
    });
    const axis = plot.locator(".graph2d-axis").nth(1);
    const before = Number(await axis.getAttribute("x1"));
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 4; i++) {
      await page.mouse.move(x + i * 5, y);
      await expect(curve).toHaveAttribute("d", /[ML]/);
    }
    await page.mouse.up();
    await expect.poll(async () => Number(await axis.getAttribute("x1"))).toBeGreaterThan(before + 10);
    await expect(status).toContainText("samples remain visible");
    const panned = await axis.getAttribute("x1");
    await page.mouse.wheel(0, -40);
    await expect(axis).not.toHaveAttribute("x1", panned!);
    await expect(curve).toHaveAttribute("d", /[ML]/);
    await expect(status).toContainText("samples remain visible");
    await page.evaluate(() => window.dispatchEvent(new Event("release-graph-sampling")));
    await expect(status).not.toBeVisible();
    await expect(curve).toHaveAttribute("d", /[ML]/);
  } finally { await closeSurfaceApp(app); }
});
