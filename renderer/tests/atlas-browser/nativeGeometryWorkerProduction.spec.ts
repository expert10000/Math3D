import { test, expect, chromium } from "@playwright/test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

test("production qualification worker starts from an opaque local-file origin", async ({ page }) => {
  const outDir = await mkdtemp(join(tmpdir(), "math3d-qualification-production-"));
  try {
    // Exercise Vite's production worker bundling, not its development-server URL.
    // A classic test harness script is intentionally used to keep Chromium's
    // normal local-file origin security restrictions enabled.
    const { build } = await import("vite");
    await build({
      root: fileURLToPath(new URL("../..", import.meta.url)),
      configFile: false,
      publicDir: false,
      logLevel: "warn",
      build: {
        outDir, emptyOutDir: true,
        lib: { entry: fileURLToPath(new URL("./nativeGeometryWorkerProductionFixture.ts", import.meta.url)), name: "QualificationFixture", formats: ["iife"], fileName: "qualification" },
      },
    });
    const script = (await readdir(outDir)).find(name => /^qualification.*\.js$/.test(name));
    expect(script).toBeTruthy();
    const html = join(outDir, "index.html");
    await writeFile(html, `<!doctype html><meta charset="UTF-8"><button>Qualify</button><pre></pre><script src="${script}"></script>`);
    const warnings: string[] = [];
    page.on("console", message => { if (message.type() === "warning") warnings.push(message.text()); });
    await page.goto(pathToFileURL(html).href);
    const worker = page.waitForEvent("worker", worker => worker.url().startsWith("blob:"));
    await page.getByRole("button", { name: "Qualify" }).click();
    // A real production Blob worker, not the desktop startup fallback.
    await worker;
    await expect(page.locator("pre")).toContainText('"status":"qualified"');
    const outcome = JSON.parse((await page.locator("pre").textContent())!);
    expect(outcome.status).toBe("report");
    expect(outcome.qualification.report.status).toBe("qualified");
    expect(outcome.qualification.report.checks).toHaveLength(10);
    expect(outcome.qualification.report.checks.every((check: { status: string }) => check.status === "pass")).toBe(true);
    expect(outcome.qualification.report.smoothIntegral.status).toBe("completed");
    expect(outcome.qualification.report.smoothIntegral.levels.map((level: { samples: number }) => level.samples)).toEqual([64, 256, 1024]);
    expect(warnings.filter(message => message.includes("using bounded desktop fallback"))).toHaveLength(0);
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});

test.describe("desktop production qualification under the Windows V8 policy", () => {
  // Reproduce the renderer's default Windows --jitless policy. This is a
  // Chromium fixture with a simulated preload marker, not an Electron run.
  test("desktop bridge selects the yielding renderer route and completes all checks", async () => {
    const browser = await chromium.launch({ args: ["--js-flags=--jitless"] });
    const page = await browser.newPage();
    const outDir = await mkdtemp(join(tmpdir(), "math3d-qualification-desktop-"));
    try {
      const { build } = await import("vite");
      await build({
        root: fileURLToPath(new URL("../..", import.meta.url)),
        configFile: false, publicDir: false, logLevel: "warn",
        build: { outDir, emptyOutDir: true,
          lib: { entry: fileURLToPath(new URL("./nativeGeometryWorkerProductionFixture.ts", import.meta.url)),
            name: "QualificationFixture", formats: ["iife"], fileName: "qualification" } },
      });
      const script = (await readdir(outDir)).find(name => /^qualification.*\.js$/.test(name));
      expect(script).toBeTruthy();
      const html = join(outDir, "index.html");
      await writeFile(html, `<!doctype html><meta charset="UTF-8"><button>Qualify</button><pre></pre><script src="${script}"></script>`);
      await page.addInitScript(() => {
        Object.defineProperty(window, "appRuntime", { value: {} });
        // Ensure the test fails if the route silently falls back to a worker.
        Object.defineProperty(window, "Worker", { value: class { constructor() { throw new Error("desktop must not create a worker"); } } });
      });
      const warnings: string[] = [];
      page.on("console", message => { if (message.type() === "warning") warnings.push(message.text()); });
      await page.goto(pathToFileURL(html).href);
      await page.getByRole("button", { name: "Qualify" }).click();
      const receipt = page.locator("pre");
      await expect(receipt).toContainText('"status":"qualified"', { timeout: 15_000 });
      expect(await receipt.getAttribute("data-phase")).toBe("final report");
      const outcome = JSON.parse((await receipt.textContent())!);
      expect(outcome.status).toBe("report");
      expect(outcome.qualification.report.status).toBe("qualified");
      expect(outcome.qualification.report.checks).toHaveLength(10);
      expect(outcome.qualification.report.checks.every((check: { status: string }) => check.status === "pass")).toBe(true);
      expect(outcome.qualification.report.smoothIntegral.status).toBe("completed");
      expect(outcome.qualification.report.smoothIntegral.levels.map((level: { samples: number }) => level.samples)).toEqual([64, 256, 1024]);
      expect(warnings.filter(message => message.includes("using bounded desktop fallback"))).toHaveLength(0);
    } finally { await browser.close(); await rm(outDir, { recursive: true, force: true }); }
  });
});
