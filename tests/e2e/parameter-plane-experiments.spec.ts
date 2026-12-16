import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ControlValues, Experiment, Math3DProject } from "@math3d/core";
import { clickGeometryControl } from "../helpers/geometryControl";
import { graphEditor, openGraphType, saveGraphEditor } from "./helpers/graphAuthoring";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, resizeSurfaceAppWindow, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("selects pairs in the cubic bifurcation diagram and locates the cusp on the function", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("graph2d-parameter-space-toggle").click();
    const explorer = page.getByTestId("graph2d-parameter-space");
    await explorer.getByRole("button", { name: "Two parameters" }).click();
    await explorer.getByRole("button", { name: "Load cusp family" }).click();
    const diagram = explorer.getByTestId("graph2d-bifurcation-diagram");
    const rootCount = explorer.getByTestId("graph2d-parameter-root-count");
    const markers = page.getByTestId("graph2d-parameter-function-root");
    await expect(diagram).toBeVisible();
    await expect(rootCount).toContainText("3 distinct real roots");
    await expect(markers).toHaveCount(3);
    const box = (await diagram.boundingBox())!;
    await diagram.click({ position: { x: box.width * .28, y: box.height * .25 } });
    await expect(rootCount).toContainText("1 distinct real root");
    await expect(explorer.getByTestId("graph2d-parameter-space-value")).not.toHaveText("2");
    await expect(explorer.getByTestId("graph2d-parameter-space-second-value")).not.toHaveText("0");
    const fold = await diagram.locator("path[data-cusp-side='1']").evaluate(path => {
      const curve = path as SVGPathElement;
      const point = curve.getPointAtLength(curve.getTotalLength() * .5);
      const { x, y } = point.matrixTransform(curve.getScreenCTM()!);
      return { x, y };
    });
    await page.mouse.click(fold.x, fold.y);
    await expect(rootCount).toContainText("2 distinct real roots");
    await expect(page.locator('[data-testid="graph2d-parameter-function-root"][data-multiplicity="2"]')).toHaveCount(1);
    await explorer.getByRole("button", { name: "Go to triple root" }).click();
    await expect(markers).toHaveCount(1);
    await expect(markers.first()).toHaveAttribute("data-multiplicity", "3");
    await expect(explorer.getByTestId("graph2d-parameter-space-value")).toHaveText("0");
    await expect(explorer.getByTestId("graph2d-parameter-space-second-value")).toHaveText("0");
  } finally {
    await closeSurfaceApp(app);
  }
});

test("selects checked x limits apart from a root merger and refreshes the contours after a range change", async ({}, info) => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1000 });
    await page.getByTestId("workspace-nav-graphs").click();
    const more = page.locator("details.graph2d-toolbar-menu");
    await more.locator("summary").click();
    await page.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    for (const [name, value] of [["a", "0.05"], ["b", "0"]]) {
      await parameters.getByRole("button", { name: "Add parameter", exact: true }).click();
      for (const [field, text] of Object.entries({ name, min: "-0.5", max: "0.5", step: "0.05", value }))
        await parameters.getByLabel(`Parameter ${field}`, { exact: true }).fill(text);
      await parameters.getByRole("button", { name: "Save parameter", exact: true }).click();
      await expect(parameters.getByLabel(`Parameter ${name}`, { exact: true })).toContainText(`${name} = ${value}`);
    }
    await page.getByTestId("graph2d-parameters-close").click();
    if (await more.getAttribute("open") !== null) await more.locator("summary").click();
    await openGraphType(page, "Function");
    const editor = graphEditor(page);
    await editor.getByLabel("Function name", { exact: true }).fill("Window quadratic");
    await editor.getByLabel("Function expression", { exact: true }).fill("(x-0.25)^2-a-b");
    await saveGraphEditor(page);
    await page.getByTestId("graph2d-parameter-space-toggle").click();
    const explorer = page.getByTestId("graph2d-parameter-space");
    await explorer.getByRole("button", { name: "Two parameters" }).click();
    await explorer.getByLabel("Root x min").fill("0");
    await explorer.getByLabel("Root x max").fill("1");
    await explorer.getByRole("button", { name: "Apply interval" }).click();
    const diagram = explorer.getByTestId("graph2d-bifurcation-diagram");
    const legend = explorer.getByLabel("Bifurcation legend");
    await expect(legend).toContainText("Root merger");
    await expect(legend).toContainText("Lower x limit (x = 0)");
    await expect(legend).toContainText("Upper x limit (x = 1)");
    await expect(explorer.getByTestId("graph2d-parameter-root-count")).toContainText("2 distinct real roots");

    const lower = diagram.getByTestId("graph2d-window-lower-segment");
    await expect(lower.first()).toBeVisible();
    const segment = lower.nth(Math.floor(await lower.count() / 2));
    await segment.scrollIntoViewIfNeeded();
    const target = await segment.evaluate((line: SVGLineElement) => {
      const { x, y } = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM()!);
      return { x, y };
    });
    await page.mouse.click(target.x, target.y);
    const selection = explorer.getByTestId("graph2d-selected-window-limit");
    const parameterSum = async () => {
      const a = Number(await explorer.getByRole("slider", { name: "a parameter-space slider" }).inputValue());
      const b = Number(await explorer.getByRole("slider", { name: "b parameter-space slider" }).inputValue());
      return a + b;
    };
    await expect(selection).toHaveText("Lower x limit selected at x = 0.");
    await expect.poll(async () => Math.abs(await parameterSum() - .0625)).toBeLessThan(1e-8);
    await explorer.getByRole("button", { name: "Locate upper x limit" }).press("Enter");
    await expect(selection).toHaveText("Upper x limit selected at x = 1.");
    await expect.poll(async () => Math.abs(await parameterSum() - .5625)).toBeLessThan(1e-8);
    await page.screenshot({ path: info.outputPath("bifurcation-x-limits.png") });

    await explorer.getByLabel("Root x min").fill("0.625");
    await explorer.getByRole("button", { name: "Apply interval" }).click();
    await expect(selection).toHaveCount(0);
    await expect(legend).toContainText("Lower x limit (x = 0.625)");
    await expect(legend).not.toContainText("Root merger");
    await explorer.getByRole("button", { name: "Locate lower x limit" }).click();
    await expect(selection).toHaveText("Lower x limit selected at x = 0.625.");
    await expect.poll(async () => Math.abs(await parameterSum() - .140625)).toBeLessThan(1e-8);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("edits a Gallery experiment, verifies an answer and reopens its exported run", async () => {
  const app = await launchSurfaceApp();
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByTestId("projects-toggle").click();
    await page.getByTestId("project-explorer-panel").getByRole("button", { name: "Experiments", exact: true }).click();
    const gallery = page.getByTestId("math-experiments");
    await gallery.getByRole("button", { name: "Understanding the derivative" }).click();
    const analysis = gallery.getByRole("table", { name: "Analysis results" });
    await expect(analysis.getByRole("row", { name: /Secant slope/ })).toContainText("3");
    await gallery.getByRole("button", { name: "Halve h" }).click();
    await expect(analysis.getByRole("row", { name: /Secant slope/ })).toContainText("2.5");
    await gallery.getByLabel("What is the exact tangent slope at the current base point a?").fill("4/2");
    await gallery.getByRole("button", { name: "Check answer" }).click();
    await expect(gallery.getByText("Correct.", { exact: true })).toBeVisible();

    await gallery.getByRole("button", { name: "Customize experiment" }).click();
    await gallery.getByLabel("Title", { exact: true }).fill("Secants and tangents");
    await gallery.getByRole("button", { name: "Save to my Gallery" }).click();
    await expect(gallery.getByText("Saved in your Gallery.")).toBeVisible();
    await gallery.getByRole("button", { name: "Halve h" }).click();
    await expect(analysis.getByRole("row", { name: /Secant slope/ })).toContainText("2.5");
    await page.evaluate(() => {
      const create = URL.createObjectURL;
      URL.createObjectURL = blob => {
        if (blob instanceof Blob && blob.type === "application/json") {
          void blob.text().then(text => sessionStorage.setItem("experiment-test-export", text));
        }
        return create.call(URL, blob);
      };
      document.addEventListener("click", event => {
        if (event.target instanceof HTMLAnchorElement && event.target.download.endsWith(".math3d-run.json")) event.preventDefault();
      }, true);
    });
    await gallery.getByRole("button", { name: "Export reproducible run" }).click();
    await expect.poll(() => page.evaluate(() => sessionStorage.getItem("experiment-test-export"))).toContain("Secants and tangents");
    const exported = await page.evaluate(() => sessionStorage.getItem("experiment-test-export"));
    await gallery.getByRole("button", { name: "Browse experiments" }).click();
    await expect(gallery.getByRole("button", { name: "Secants and tangents", exact: true })).toBeVisible();
    await gallery.getByLabel("Import experiment or run").setInputFiles({
      name: "secants-and-tangents.math3d-run.json", mimeType: "application/json", buffer: Buffer.from(exported!),
    });
    await expect(gallery.getByRole("heading", { name: "Secants and tangents" })).toBeVisible();
    await expect(analysis.getByRole("row", { name: /Secant slope/ })).toContainText("2.5");
    await page.setViewportSize({ width: 480, height: 900 });
    await expect(gallery.getByRole("heading", { name: "Secants and tangents" })).toBeVisible();
    expect(await gallery.evaluate(element => element.getBoundingClientRect().right)).toBeLessThanOrEqual(480);
  } finally {
    await closeSurfaceApp(app);
  }
});

test("reopens a pinned Experiment Geometry scene and marks a saved edit stale", async () => {
  test.setTimeout(180_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  const geometry = core.createGeometryDocument({
    stableKey: "experiment-box-scene", metadata: { title: "Box scene" },
    source: { geometry: null, surfaces: [], constructions: [], relationships: [], parameters: {}, extensions: {},
      objects: [{ id: "box", type: "box", params: { width: 2, height: 3, depth: 4 },
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } } }],
    },
  });
  const project = core.createMath3DProject(core.createMixedWorkspaceDocument({
    entries: [{ module: "geometry", checkpoint: geometry, expected: geometry.identity, replay: null }],
    activeDocumentIds: [geometry.identity.id], results: [], relations: [], artifacts: [], committedSelection: null, constructions: [],
  }), { stableKey: "experiment-box-project", title: "Box experiment project" });
  const projectPanel = (page: Page) => page.getByTestId("project-explorer-panel");
  const showGallery = async (page: Page) => {
    const panel = projectPanel(page);
    if (!await panel.isVisible()) await page.getByTestId("projects-toggle").click();
    if (await panel.getAttribute("data-project-placement")) await panel.getByTestId("project-gallery-layout-toggle").click();
    if (await panel.locator(".project-gallery-layout-detail").count()) await panel.getByTestId("project-detail-toggle").click();
    await expect(panel.getByTestId("project-library")).toBeVisible();
    return panel;
  };
  const closeProjects = async (page: Page) => {
    const panel = projectPanel(page);
    if (await panel.isVisible()) await panel.getByRole("button", { name: "Close project explorer" }).click();
  };
  const experiments = async (page: Page) => {
    const panel = await showGallery(page);
    await panel.getByRole("button", { name: "Experiments", exact: true }).click();
    return panel.getByTestId("math-experiments");
  };
  const measure = async (page: Page, expected: number) => {
    const volume = page.getByTestId("geometry-object-volume");
    if (!await volume.isVisible()) await clickGeometryControl(page, "geometry-professional-panel-object");
    await expect(volume).toContainText(`${expected}.0 scene-unit³`);
  };
  let app: LaunchedSurfaceApp | null = null;
  try {
    app = await launchSurfaceApp();
    let page = app.page;
    await resetSurfaceAppState(page);
    await resizeSurfaceAppWindow(app, 1680, 1050);
    const projects = await showGallery(page);
    await projects.getByTestId("project-import-file").setInputFiles({
      name: "box.math3d-project.json", mimeType: "application/json", buffer: Buffer.from(core.serializeMath3DProject(project)),
    });
    await expect(projects.getByTestId("project-import-open")).toBeEnabled();
    await projects.getByTestId("project-import-open").click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    await closeProjects(page);
    await measure(page, 24);

    let gallery = await experiments(page);
    await gallery.getByRole("button", { name: "New experiment" }).click();
    await gallery.getByLabel("Title", { exact: true }).fill("Volume of a box");
    await gallery.getByText("Scientific calculations (0)", { exact: true }).click();
    await gallery.getByRole("button", { name: "Add calculation" }).click();
    await gallery.getByLabel("Result label").fill("Box volume");
    await gallery.getByLabel("Function of x").fill("2*3*4");
    await gallery.getByLabel("Linked Project scene").selectOption({ label: `Box scene (revision ${geometry.identity.revision})` });
    await gallery.getByRole("button", { name: "Save to my Gallery" }).click();
    await expect(gallery.getByTestId("experiment-scene-status")).toHaveAttribute("data-status", "current");
    const volumeResult = (gallery: Locator) =>
      gallery.getByRole("row", { name: /Box volume/ }).getByRole("cell").first();
    await expect(volumeResult(gallery)).toHaveText("24");
    const path = test.info().outputPath("box.math3d-run.json");
    await app.app.evaluate(({ session }, filename) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(filename));
    }, path);
    await gallery.getByRole("button", { name: "Export reproducible run" }).click();
    const readRun = (): { format: "math3d-experiment-run"; version: 1; experiment: Experiment; values: ControlValues } | null => {
      try { return JSON.parse(readFileSync(path, "utf8")); } catch { return null; }
    };
    await expect.poll(() => readRun()?.experiment.scene).toMatchObject({
      documentId: geometry.identity.id, projectId: project.identity.id,
      source: { revision: geometry.identity.revision, structuralHash: geometry.identity.structuralHash },
    });
    const recorded = readRun()!;

    const profile = app.profileDir;
    await app.app.close();
    app = await launchSurfaceApp({}, profile);
    page = app.page;
    await resizeSurfaceAppWindow(app, 1680, 1050);
    await (await showGallery(page)).getByTestId(`project-open-saved-${project.identity.id}`).click();
    await expect(page.getByTestId("project-geometry-editor")).toBeVisible();
    await closeProjects(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await expect(page.getByTestId("graphs-workspace")).toBeVisible();
    gallery = await experiments(page);
    const importRun = async (run: typeof recorded) => {
      const browse = gallery.getByRole("button", { name: "Browse experiments" });
      if (await browse.isVisible()) await browse.click();
      await gallery.getByLabel("Import experiment or run").setInputFiles({
        name: "box.math3d-run.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(run)),
      });
      await expect(volumeResult(gallery)).toHaveText("24");
    };
    await importRun(recorded);
    const sceneButton = gallery.getByRole("button", { name: "Box scene", exact: true });
    await expect(gallery.getByTestId("experiment-scene-status")).toHaveAttribute("data-status", "current");
    await sceneButton.click();
    await expect(page.getByTestId("project-geometry-editor")).toContainText(geometry.identity.id);
    await closeProjects(page);
    await measure(page, 24);

    await page.getByTestId("project-geometry-param-width").fill("5");
    await measure(page, 60);
    const editProject = await showGallery(page);
    await editProject.getByRole("button", { name: "View current project", exact: true }).click();
    await editProject.getByTestId("project-save").click();
    await expect(editProject.getByTestId("project-message")).toContainText("Saved");
    const newer: Math3DProject = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(newer.identity.id).toBe(project.identity.id);
    const updated = newer.workspace.entries.find(entry => entry.expected.id === geometry.identity.id)!;
    expect(updated.expected.revision).toBeGreaterThan(geometry.identity.revision);
    expect(updated.expected.structuralHash).not.toBe(geometry.identity.structuralHash);

    gallery = await experiments(page);
    await importRun(recorded);
    await expect(gallery.getByTestId("experiment-scene-status")).toHaveAttribute("data-status", "stale");
    await expect(sceneButton).toBeDisabled();
    const { source: _pin, ...legacyScene } = recorded.experiment.scene!;
    await importRun({ ...recorded, experiment: { ...recorded.experiment, scene: legacyScene } });
    await expect(gallery.getByTestId("experiment-scene-status")).toHaveAttribute("data-status", "unverified");
    await expect(sceneButton).toBeDisabled();
  } finally { await closeSurfaceApp(app); }
});
