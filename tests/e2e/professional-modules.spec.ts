import { expect, test, type Page } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState, resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

async function guided(page: Page) {
  await page.getByTestId("open-module-study").click();
  const study = page.getByTestId("module-study");
  await expect(study).toBeVisible();
  return study;
}

// Read the actual file blob at the download boundary, without opening the OS save dialog.
async function exportStudy(page: Page) {
  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (!this.download.endsWith("-study.json")) return click.call(this);
      HTMLAnchorElement.prototype.click = click;
      void fetch(this.href).then(r => r.text()).then(raw => sessionStorage.setItem("study-file", raw));
    };
    sessionStorage.removeItem("study-file");
  });
  await page.getByTestId("module-study").getByRole("button", { name: "Export report" }).click();
  await page.waitForFunction(() => !!sessionStorage.getItem("study-file"));
  return page.evaluate(() => JSON.parse(sessionStorage.getItem("study-file")!));
}

test("Studies opens the chosen stage across modules and launches the Geometry construction viewer", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    const shortcut = page.getByTestId("open-study-gallery");
    const gallery = page.getByTestId("study-gallery");
    const study = page.getByTestId("module-study");
    await shortcut.click();
    await gallery.getByLabel("Find a study").fill("area");
    await gallery.getByTestId("launch-graph-integral").click();
    await expect(study.getByLabel("Integrate |f|")).toBeVisible();
    const lower = study.getByRole("spinbutton", { name: "Lower bound value" });
    await lower.fill("-1.25");
    await lower.press("Enter");
    await expect(study.getByRole("slider", { name: "Lower bound" })).toHaveValue("-1.25");
    await study.getByRole("button", { name: "Expand results" }).click();
    await expect(study.locator("aside")).toBeHidden();
    await study.getByRole("button", { name: "Show controls" }).click();
    await expect(lower).toHaveValue("-1.25");
    await study.getByRole("button", { name: "Studies", exact: true }).click();
    await gallery.getByRole("button", { name: "Curves", exact: true }).click();
    await gallery.getByTestId("launch-curves-sweep").click();
    await expect(study.locator("aside [aria-current=step]")).toContainText("Sweep");
    await study.getByTestId("study-full-workspace").click();
    await shortcut.click();
    await gallery.getByRole("button", { name: "Mesh", exact: true }).click();
    await gallery.getByTestId("launch-mesh-sections").click();
    await expect(study.locator("aside [aria-current=step]")).toContainText("Sections");
    await study.getByTestId("study-full-workspace").click();
    await shortcut.click();
    await gallery.getByRole("button", { name: "Geometry", exact: true }).click();
    await gallery.getByTestId("launch-geometry-bend").click();
    await expect(page.getByTestId("study-strip")).toContainText("Bent tube");
    await page.getByTestId("geometry-focus-gallery").click();
    await expect(gallery.getByTestId("launch-geometry-bend")).toBeVisible();
    await gallery.getByRole("button", { name: "Close study gallery" }).click();
    await page.getByTestId("geometry-study-viewer").getByRole("button", { name: "Full workspace" }).click();
    await expect(shortcut).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});

test("Graph study distinguishes signed and absolute area, withholds pole integrals and publishes a field", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    const study = await guided(page);
    await study.getByLabel("Function model").selectOption("cubic");
    await expect(study).toContainText("First derivative");
    await expect(study).toContainText(/left limit (?!—)/);
    await study.getByTestId("study-next").click();
    await expect(study).toContainText(/Signed integral0/);
    await study.getByLabel("Integrate |f|").check();
    await expect(study.getByText("Absolute area")).toBeVisible();
    const report = await exportStudy(page);
    expect(report).toMatchObject({ schema: "math3d.study-report/v1", module: "Graph" });
    expect(report.integration[1].value).toBeCloseTo(5, 4);
    await study.getByLabel("Function model").selectOption("pole");
    await expect(study.getByRole("alert")).toContainText("Integral unresolved");
    await study.getByTestId("study-next").click();
    await expect(study).toContainText("Absolute error");
    await study.getByLabel("System").selectOption("spiral");
    await expect(study).toContainText("attracting spiral");
    await study.getByRole("button", { name: "Add to Graph" }).click();
    await expect(study).toHaveCount(0);
    await expect(page.getByText("Rotating linear field", { exact: true }).first()).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});

test("Curves links an exact station to Graph and a swept snapshot to Mesh and back through a section", async () => {
  test.setTimeout(90000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const study = await guided(page);
    await study.getByLabel("Curve source").selectOption("helix3d");
    await expect(study).toContainText(/Helix/i);
    await study.getByRole("button", { name: /Plot .* in Graph/ }).click();
    const link = page.getByTestId("study-profile-return");
    await expect(link).toContainText("Sample");
    await link.getByRole("button", { name: "Show in Curves" }).click();
    await guided(page);
    await study.getByLabel("Curve source").selectOption("semicubicalCusp");
    await study.getByRole("button", { name: "Next singular station" }).click();
    await expect(study).toContainText("Undefined");
    await study.getByLabel("Curve source").selectOption("circle2d");
    await study.getByTestId("study-next").click();
    await study.getByTestId("study-next").click();
    await study.getByRole("button", { name: "Open snapshot in Mesh" }).click();
    await guided(page);
    await expect(study).toContainText("2304");
    await study.getByRole("button", { name: /Solid check/ }).click();
    await expect(study).toContainText(/Solid statusvalid/);
    const { evidence, solidResult } = await exportStudy(page);
    expect(solidResult.shells[0].genus).toBe(1);
    expect(evidence.summary.coverage.solidStatus).toBe("valid");
    // A 12-sided section swept along a regular 96-gon has two polygonal area factors.
    const polygonVolume = 96 * Math.sin(2 * Math.PI / 96) * 6 * Math.sin(2 * Math.PI / 12) * .08 ** 2;
    expect(solidResult.volume).toBeCloseTo(polygonVolume, 5);
    await study.getByRole("navigation", { name: "Mesh study steps" }).getByRole("button", { name: /Sections/ }).click();
    await study.getByRole("slider", { name: "Height (%)" }).press("ArrowRight");
    await expect(study).toContainText("Loop area");
    await study.getByRole("button", { name: "Open path in Curves" }).click();
    await expect(page.getByTestId("curve-viewer-canvas")).toBeVisible();
    await expect(page.getByTestId("app-status-bar")).toContainText(/path 1/i);
    await guided(page);
    await expect(study.getByRole("heading", { name: "Recorded path" })).toBeVisible();
    await study.getByTestId("study-next").click();
    await expect(study.getByRole("img", { name: "Turning angles" })).toBeVisible();
    const record = await exportStudy(page);
    expect(record.total).toBeGreaterThan(0);
    expect(record.turning.x.at(-1)).toBeCloseTo(record.total);
    expect(record.turning.locations.at(-1)).toBe(1);
  } finally { await closeSurfaceApp(ctx); }
});

async function saveAndReopen(page: Page, geometry: boolean) {
  await page.getByTestId("projects-toggle").click();
  const panel = page.getByTestId("project-explorer-panel");
  await panel.getByTestId(geometry ? "project-new-geometry-mesh" : "project-new").click();
  await panel.getByTestId("project-title").fill("Station recovery");
  await panel.getByTestId("project-save").click();
  await expect(panel.getByTestId("project-message")).toContainText("Saved", { timeout: 30000 });
  await page.reload();
  await openLastSavedProject(page);
  await page.getByTestId(geometry ? "workspace-nav-geometry" : "workspace-nav-graphs").click();
}

test("saved Graph profile returns to the selected curve station after project reopen", async () => {
  test.setTimeout(120000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const study = await guided(page);
    await study.getByLabel("Curve source").selectOption("helix3d");
    await expect(study).toContainText(/Helix/i);
    await study.getByRole("button", { name: /Plot .* in Graph/ }).click();
    const link = page.getByTestId("study-profile-return");
    const sample = link.getByLabel("Linked study sample");
    await sample.press("Home");
    await sample.press("ArrowRight");
    await expect(sample).toHaveValue("1");
    const reading = await link.getByRole("status").innerText();
    expect(reading).toMatch(/y = .*u = /);
    await saveAndReopen(page, false);
    await expect(link.getByRole("status")).toHaveText(reading);
    await expect(sample).toHaveValue("1");
    await link.getByRole("button", { name: "Show in Curves" }).click();
    await guided(page);
    await expect(study).toContainText(/Helix/i);
  } finally { await closeSurfaceApp(ctx); }
});

test("saved Geometry can undo and redo a detached Mesh study copy after project reopen", async () => {
  test.setTimeout(120000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByRole("button", { name: "Mesh", exact: true }).first().click();
    await page.getByRole("button", { name: "Mesh presets", exact: true }).first().click();
    await page.getByTestId("mesh-preset-card-mesh_icosphere").click();
    const study = await guided(page);
    await study.getByTestId("study-next").click();
    await study.getByRole("button", { name: "Save copy in Geometry" }).click();
    const summary = page.getByTestId("geometry-inspector-summary");
    await expect(summary).toContainText(/refined/i);
    await saveAndReopen(page, true);
    await expect(summary).toContainText(/refined/i);
    await page.getByTestId("geometry-viewer-undo").click();
    await expect(summary).not.toContainText(/refined/i);
    await page.getByTestId("geometry-viewer-redo").click();
    await expect(summary).toContainText(/refined/i);
  } finally { await closeSurfaceApp(ctx); }
});

test("Mesh preview saves a separate Geometry copy and leaves source counts unchanged", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const mesh = page.getByRole("button", { name: "Mesh", exact: true }).first();
    await mesh.click();
    await page.getByRole("button", { name: "Mesh presets", exact: true }).first().click();
    await page.getByTestId("mesh-preset-card-mesh_icosphere").click();
    const study = await guided(page);
    const counts = study.locator("dl dd").first();
    await expect(counts).toHaveText(/^\d+ \/ \d+$/);
    const original = await counts.innerText();
    const fingerprint = (await exportStudy(page)).fingerprint;
    expect(fingerprint).toBeTruthy();
    await study.getByTestId("study-next").click();
    const copy = study.getByRole("button", { name: "Save copy in Geometry" });
    await expect(copy).toBeEnabled();
    await study.getByLabel("Include edge neighbors").check();
    await expect(copy).toBeEnabled();
    const cells = study.getByRole("row").filter({ hasText: /^Faces/ }).getByRole("cell");
    expect(Number(await cells.nth(2).innerText())).toBeGreaterThan(Number(await cells.nth(1).innerText()));
    await study.getByLabel("Show original").check();
    await expect(copy).toBeDisabled();
    await study.getByLabel("Show original").uncheck();
    await copy.click();
    await expect(study).toHaveCount(0);
    await expect(mesh).toBeVisible();
    await expect(page.getByTestId("geometry-inspector-summary")).toContainText(/refined/i);
    await mesh.click();
    await guided(page);
    await expect(counts).toHaveText(original);
    expect((await exportStudy(page)).fingerprint).toEqual(fingerprint);
    await page.keyboard.press("Escape");
    await expect(study).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("Curve gallery leaves space for the live canvas and Graph probe controls fit the inspector", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(ctx, 1390, 850);
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    const toggle = page.getByRole("button", { name: "Equations", exact: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.poll(() => page.getByTestId("curve-viewer-canvas").evaluate(e => e.clientWidth)).toBeGreaterThan(350);
    await expect(page.getByTestId("curve-viewer-canvas")).toBeInViewport({ ratio: 0.8 });
    await toggle.click();
    await expect(page.locator("#curve-stage-definition")).toBeVisible();
    await toggle.click();
    await expect(page.locator("#curve-stage-definition")).toBeHidden();
    await page.getByTestId("workspace-nav-graphs").click();
    const probes = page.getByTestId("graph2d-probes").filter({ visible: true }).first();
    await expect(probes).toBeVisible();
    expect(await probes.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  } finally { await closeSurfaceApp(ctx); }
});
