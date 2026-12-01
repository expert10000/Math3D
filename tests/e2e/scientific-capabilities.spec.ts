import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("Geometry capability catalog routes the Atlas, triage and an individual construction tool", async ({}, testInfo) => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1000));
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-geometry").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await expect(ctx.page.getByTestId("scientific-capabilities-module")).toHaveValue("geometry");
    await expect(panel.getByRole("button", { name: "In Math3D" })).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: "Coverage" }).click();
    const coverage = ctx.page.getByTestId("scientific-capability-coverage");
    await expect(coverage).toBeVisible();
    expect(Number((await ctx.page.getByTestId("coverage-selected-workspace").locator("strong").textContent()) ?? "0"))
      .toBeGreaterThan(100);
    await expect(ctx.page.getByTestId("coverage-kind-constructors")).toContainText("5");
    await ctx.page.screenshot({ path: testInfo.outputPath("geometry-capabilities-coverage.png"), fullPage: true });
    await panel.getByRole("button", { name: "Coverage" }).click();
    await expect(panel.getByTestId("workspace-feature-geometry.lineage-atlas")).toBeVisible();
    await panel.getByTestId("workspace-feature-geometry.lineage-atlas").click();
    await expect(panel.getByTestId("workspace-role-geometry.lineage-atlas"))
      .toContainText("Registry kind: visualization");
    await ctx.page.screenshot({ path: testInfo.outputPath("geometry-capabilities-catalog.png"), fullPage: true });
    await panel.getByRole("button", { name: "Open workspace" }).click();
    const atlas = ctx.page.getByTestId("geometry-construction-lineage-atlas");
    await expect(atlas).toBeVisible();
    await expect.poll(() => atlas.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.top >= 0 && bounds.top < window.innerHeight - 120 && bounds.bottom <= window.innerHeight + 1;
    })).toBe(true);
    await expect(atlas.getByTestId("geometry-atlas-map")).toBeVisible();
    await atlas.getByRole("button", { name: "Close" }).click();

    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await panel.getByRole("button", { name: "Analyze (" }).click();
    await panel.getByTestId("workspace-feature-geometry.impact-triage").click();
    await expect(panel.getByTestId("workspace-role-geometry.impact-triage"))
      .toContainText("Registry kind: command");
    await panel.getByRole("button", { name: "Open workspace" }).click();
    await expect(atlas.getByTestId("geometry-atlas-triage")).toBeVisible();
    await expect.poll(() => atlas.evaluate(element => element.getBoundingClientRect().bottom <= window.innerHeight + 1))
      .toBe(true);
    await ctx.page.screenshot({ path: testInfo.outputPath("geometry-capabilities-triage-route.png"), fullPage: true });
    await atlas.getByRole("button", { name: "Close" }).click();

    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await panel.getByRole("button", { name: "Create (" }).click();
    await panel.getByTestId("workspace-feature-geometry.construct.curve-bezier").click();
    await panel.getByRole("button", { name: "Open workspace" }).click();
    await expect(ctx.page.getByTestId("geometry-construct-tool-curve-bezier"))
      .toHaveAttribute("aria-pressed", "true");
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await panel.getByTestId("workspace-feature-geometry.reference.face-centroid").click();
    await panel.getByRole("button", { name: "Open workspace" }).click();
    await expect(ctx.page.getByTestId("geometry-construct-category-points")).toHaveAttribute("open", "");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("module capability discovery follows navigation and opens the verified Surface operation", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1000));
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-surfaces").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    const module = ctx.page.getByTestId("scientific-capabilities-module");
    await expect(panel).toBeVisible();
    await expect(module).toHaveValue("surface");
    await panel.getByRole("button", { name: "Coverage" }).click();
    await expect(ctx.page.getByTestId("scientific-capability-coverage")).toBeVisible();
    await expect(ctx.page.getByTestId("coverage-selected-workspace")).toContainText("20");
    await expect(ctx.page.getByTestId("coverage-category-Analyze")).toContainText("11");
    await expect(ctx.page.getByTestId("coverage-kind-constructors")).toContainText("1");
    await expect(ctx.page.getByTestId("coverage-module-graph3d")).toBeVisible();
    await ctx.page.getByTestId("coverage-module-mesh").getByRole("button").click();
    await expect(module).toHaveValue("mesh");
    await ctx.page.getByTestId("coverage-module-surface").getByRole("button").click();
    await expect(module).toHaveValue("surface");
    await panel.getByRole("button", { name: "View operations" }).click();
    await expect(ctx.page.getByTestId("available-operation-surface.curvature.compute")).toBeVisible();
    await expect(ctx.page.getByTestId("available-operation-surface.curvature.compute"))
      .toContainText("C4");
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Current object" }).click();
    await expect(ctx.page.getByTestId("scientific-inventory-current-object"))
      .toContainText("Execution requires a verified input adapter");
    await expect(ctx.page.getByTestId("scientific-inventory-current-object"))
      .toContainText("unverified");
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Results" }).click();
    await expect(ctx.page.getByTestId("scientific-inventory-results"))
      .toContainText("0 contract-checked shared results");
    await panel.getByRole("button", { name: "Capabilities", exact: true }).click();
    await expect(ctx.page.getByTestId("inventory-capability-surface.curvature.gaussian"))
      .toContainText("C4");
    await expect(panel.getByRole("heading", { name: "Registered operations" })).toBeVisible();
    await panel.getByRole("button", { name: "Operations", exact: true }).click();
    await expect(ctx.page.getByTestId("unavailable-operation-surface.curvature.analytic-reference"))
      .toBeVisible();
    await panel.getByRole("button", { name: "In Math3D" }).click();
    await expect(ctx.page.getByTestId("workspace-feature-surface.surface-features")).toBeVisible();
    await panel.getByRole("button", { name: /^Create \(/ }).click();
    await expect(ctx.page.getByTestId("workspace-feature-surface.create.explicit")).toBeVisible();
    await ctx.page.getByTestId("workspace-feature-surface.create.parametric").click();
    await expect(ctx.page.getByTestId("workspace-role-surface.create.parametric"))
      .toContainText("Registry kind: constructor");
    await expect(ctx.page.getByTestId("workspace-feature-surface.surface-features")).toHaveCount(0);
    await panel.getByRole("button", { name: /^Analyze \(/ }).click();
    await expect(ctx.page.getByTestId("workspace-feature-surface.surface-features")).toBeVisible();
    await panel.getByRole("button", { name: "Open workspace" }).click();
    await expect(panel).toHaveCount(0);
    await expect(ctx.page.getByTestId("surfaces-left-tab-analysis")).toHaveAttribute("aria-pressed", "true");
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await module.selectOption("graph3d");
    await panel.getByRole("button", { name: "Operations" }).click();
    await expect(ctx.page.getByTestId("available-operation-graph3d.critical.diagonal-quadratic"))
      .toBeVisible();
    await panel.getByRole("button", { name: "In Math3D" }).click();
    await expect(panel).toContainText("No dedicated workspace feature");
    await panel.getByRole("button", { name: "Operations" }).click();
    await expect(ctx.page.getByTestId("available-operation-graph3d.gradient.quadratic")).toBeVisible();
    await ctx.page.getByTestId("workspace-nav-mesh").click();
    await expect(module).toHaveValue("mesh");
    await expect(ctx.page.getByTestId("available-operation-mesh.normals.compute")).toBeVisible();
    await ctx.page.getByTestId("workspace-nav-surfaces").click();
    await expect(module).toHaveValue("surface");
    await ctx.page.getByTestId("available-operation-surface.curvature.compute")
      .getByRole("button", { name: "Open computation" }).click();
    await expect(panel).toHaveCount(0);
    await expect(ctx.page.getByTestId("surface-module-actions")).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Graph controls are registered and linked to their workspace entries", async ({}, info) => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.setViewportSize({ width: 1440, height: 900 });
    await ctx.page.getByTestId("workspace-nav-graphs").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await expect(ctx.page.getByTestId("scientific-capabilities-module")).toHaveValue("graph2d");
    await expect(panel.getByRole("heading", { name: /Registered workspace functions/ })).toBeVisible();
    const search = panel.getByRole("textbox", { name: "Search capabilities" });
    await search.fill("parameter-inspection");
    await panel.getByTestId("registered-function-graph2d.visualization.view.parameter-inspection").click();
    await expect(panel.getByTestId("workspace-feature-graph2d.view.parameter-inspection")).toBeVisible();
    await expect(panel.getByTestId("workspace-role-graph2d.visualization.view.parameter-inspection"))
      .toContainText("Registry kind: visualization");
    await panel.getByRole("button", { name: "Operations", exact: true }).click();
    await expect(panel).toContainText("No available scientific operation matches the search.");
    await expect(panel.getByTestId("registered-function-graph2d.visualization.view.parameter-inspection"))
      .toBeVisible();
    await ctx.page.screenshot({ path: info.outputPath("graph-registered-functions.png") });
    await search.fill("");
    await expect(panel.getByTestId("registered-function-graph2d.command.study.probes")).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});

test("Quantum capability discovery opens the verified examples entry", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await ctx.page.getByTestId("scientific-capabilities-module").selectOption("quantum");
    await panel.getByRole("button", { name: "In Math3D" }).click();
    await expect(panel.getByTestId("workspace-feature-quantum.create")).toBeVisible();
    await panel.getByRole("button", { name: "Open verified examples" }).click();
    await expect(ctx.page.getByRole("dialog", { name: "Verified quantum examples" })).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("verified Mesh normals route opens Mesh analysis", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-mesh").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const operation = ctx.page.getByTestId("available-operation-mesh.normals.compute");
    await expect(operation).toBeVisible();
    await operation.getByRole("button", { name: "Open computation" }).click();
    await expect(ctx.page.getByTestId("scientific-capabilities-panel")).toHaveCount(0);
    await expect(ctx.page.getByTestId("mesh-workspace-left-tab-analyze"))
      .toHaveAttribute("aria-pressed", "true");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("parametric Surface operation computes in the capabilities panel", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-surfaces").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await ctx.page.getByTestId("available-operation-surface.curvature.parametric")
      .getByRole("button", { name: /Compute parametric Surface curvature/ }).click();
    await ctx.page.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Compute" }).click();
    const editor = ctx.page.getByTestId("parametric-curvature-panel");
    await expect(editor).toBeVisible();
    await editor.getByRole("spinbutton", { name: "U samples" }).fill("5");
    await editor.getByRole("spinbutton", { name: "V samples" }).fill("5");
    await editor.getByRole("button", { name: "Compute curvature" }).click();
    await expect(editor.getByRole("status")).toContainText("25 samples", { timeout: 30_000 });
    await expect(editor.getByRole("status")).toContainText("reference passed");
    await expect(editor.getByRole("img", { name: "Gaussian curvature field" })).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("operation inspector exposes scientific contract and validation history", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-surfaces").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await ctx.page.getByTestId("available-operation-surface.curvature.parametric")
      .getByRole("button", { name: /Compute parametric Surface curvature/ }).click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await expect(panel).toHaveClass(/is-inspecting/);
    await expect(panel.locator(".scientific-capabilities-browser")).toBeHidden();
    const inspectorWidth = await panel.locator(".scientific-capabilities-inspector")
      .evaluate(element => element.getBoundingClientRect().width);
    expect(inspectorWidth).toBeGreaterThan(550);
    await expect.poll(() => panel.getByRole("navigation", { name: "Operation details" })
      .evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await panel.getByRole("button", { name: "Back to operations" }).click();
    await expect(panel.locator(".scientific-capabilities-browser")).toBeVisible();
    await ctx.page.getByTestId("available-operation-surface.curvature.parametric")
      .getByRole("button", { name: /Compute parametric Surface curvature/ }).click();
    const tabs = ctx.page.getByRole("navigation", { name: "Operation details" });
    await tabs.getByRole("button", { name: "Inputs" }).click();
    await expect(ctx.page.getByTestId("operation-inputs")).toContainText("surface.expressions.x");
    await tabs.getByRole("button", { name: "Theory" }).click();
    await expect(ctx.page.getByTestId("operation-theory")).toContainText("matching exact preset");
    await tabs.getByRole("button", { name: "Tests" }).click();
    await expect(ctx.page.getByTestId("operation-tests"))
      .toContainText("parametricCurvatureOperation.test.ts");
    await tabs.getByRole("button", { name: "History" }).click();
    await expect(ctx.page.getByTestId("operation-history"))
      .toContainText("Versioned execution history is not recorded");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("generic workflow editor runs a verified Mesh node", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await ctx.page.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Workflow" }).click();
    const editor = ctx.page.getByTestId("scientific-workflow-editor");
    await editor.locator("summary").first().click();
    await editor.getByRole("combobox", { name: "Workflow operation" })
      .selectOption("mesh.normals.compute");
    await editor.getByRole("button", { name: "Add step" }).click();
    await editor.getByRole("textbox", { name: "Step 1 input" }).fill(JSON.stringify({ mesh: {
      positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2],
    } }));
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText("step1 · mesh.normals.compute · completed",
      { timeout: 30_000 });
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("Journey designer edits a visual path, validates, imports, previews, and exports", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1500, 1000));
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await panel.getByRole("button", { name: "Workflow", exact: true }).click();
    const workflowEditor = panel.getByTestId("scientific-workflow-editor");
    await workflowEditor.locator("summary").first().click();
    await workflowEditor.getByRole("button", { name: "Add step" }).click();
    await workflowEditor.getByRole("button", { name: "Open Journey designer" }).click();
    await expect(panel.getByTestId("journey-definition-designer")).toBeVisible();
    await panel.getByTestId("open-journey-designer").click();
    await expect(workflowEditor.getByLabel("Workflow graph", { exact: true })).toContainText("step1");
    await panel.getByTestId("open-journey-designer").click();
    const designer = panel.getByTestId("journey-definition-designer");
    await expect(designer.getByLabel("Journey path")).toBeVisible();
    await expect(ctx.page.getByTestId("workspace-dock-maximize-viewer"))
      .toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => panel.evaluate(element => element.getBoundingClientRect().width))
      .toBeGreaterThan(900);
    await panel.getByTestId("open-journey-designer").click();
    await expect(ctx.page.getByTestId("workspace-dock-maximize-viewer"))
      .toHaveAttribute("aria-pressed", "false");
    await panel.getByTestId("open-journey-designer").click();
    await expect(designer.getByRole("button", { name: "JSON", exact: true })).toHaveCount(0);
    await designer.getByRole("textbox", { name: "Journey title" }).fill("My review");
    await designer.getByRole("button", { name: "Add step" }).click();
    await designer.getByRole("textbox", { name: "Step label" }).fill("Inspect Mesh");
    await designer.getByRole("combobox", { name: "Step route" }).selectOption("mesh.review");
    await expect(designer.getByRole("navigation", { name: "New Journey steps" }))
      .toContainText("2 Inspect Mesh");
    await designer.getByRole("button", { name: "Add Flow" }).click();
    await designer.getByRole("textbox", { name: "Flow ID" }).fill("mesh-check");
    await designer.getByRole("combobox", { name: "Flow route" }).selectOption("mesh.review");
    await designer.getByTestId("journey-designer-step-1").click();
    await designer.getByRole("combobox", { name: "Step Flow reference" }).selectOption("mesh-check");
    await designer.getByRole("button", { name: "Add subflow" }).click();
    await designer.getByRole("button", { name: "Add substep" }).click();
    await designer.getByRole("textbox", { name: "Substep label" }).fill("Check quality");
    await designer.getByRole("textbox", { name: "Substep detail" }).fill("Inspect retained Mesh quality.");
    await designer.getByRole("combobox", { name: "Substep decision" }).selectOption("approval");
    await expect(designer.getByRole("button", { name: "Export definition" })).toBeDisabled();
    await designer.getByRole("textbox", { name: "Decision prompt" }).fill("Approve Mesh quality.");
    await expect(designer.getByRole("button", { name: "Export definition" })).toBeEnabled();
    await expect(designer.getByLabel("Journey preview")).toContainText("Check quality");
    await panel.locator(".scientific-capabilities-designer").evaluate(element => { element.scrollTop = 0; });
    await ctx.page.screenshot({ path: test.info().outputPath("journey-designer-workspace.png") });
    const imported = { schemaVersion: 1, id: "imported-journey", title: "Imported journey",
      ariaLabel: "Imported review steps", flows: [], steps: [{ id: "review", label: "Review",
        route: "mesh.review", requiredCapabilities: ["mesh.review"],
        decision: { kind: "manual", prompt: "Inspect the Mesh." } }] };
    await designer.locator('input[type="file"]').setInputFiles({ name: "catenoid.json",
      mimeType: "application/json", buffer: Buffer.from(JSON.stringify(imported)) });
    await expect(designer.getByRole("textbox", { name: "Journey title" }))
      .toHaveValue("Imported journey");
    await designer.locator('input[type="file"]').setInputFiles({ name: "oversized.json",
      mimeType: "application/json", buffer: Buffer.alloc(1024 * 1024 + 1) });
    await expect(designer.getByText("Import failed: Definition exceeds 1 MiB.")).toBeVisible();
    const file = test.info().outputPath("imported-journey.journey.v1.json");
    await ctx.app.evaluate(({ session }, target) => session.defaultSession.once("will-download",
      (_event, item) => item.setSavePath(target)), file);
    await designer.getByRole("button", { name: "Export definition" }).click();
    await expect.poll(() => { try { return JSON.parse(readFileSync(file, "utf8")).id; }
      catch { return null; } }).toBe("imported-journey");
    await expect(designer.getByLabel("Main viewer link")).toContainText("Mesh review viewer");
    await designer.getByRole("button", { name: "Open in main workspace" }).click();
    await expect(panel).toHaveCount(0);
    await expect(ctx.page.getByTestId("workspace-dock-maximize-viewer"))
      .toHaveAttribute("aria-pressed", "false");
    await expect(ctx.page.locator('[data-testid="main-viewer"]:visible').first()).toBeVisible();
  } finally { await closeSurfaceApp(ctx); }
});

test("workflow graph connects ports and saves a reusable workflow with retained results", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await panel.getByRole("button", { name: "Workflow", exact: true }).click();
    const editor = panel.getByTestId("scientific-workflow-editor");
    await editor.locator("summary").first().click();
    await editor.getByRole("textbox", { name: "Workflow name" }).fill("Derivative to roots");
    await editor.getByRole("combobox", { name: "Workflow operation" })
      .selectOption("graph2d.derivative.polynomial");
    await editor.getByRole("button", { name: "Add step" }).click();
    await editor.getByRole("combobox", { name: "Workflow operation" })
      .selectOption("graph2d.roots.quadratic");
    await editor.getByRole("button", { name: "Add step" }).click();
    await expect(editor.getByLabel("Workflow graph", { exact: true })).toContainText("step2");
    await editor.getByRole("combobox", { name: "Connect step2 a" })
      .selectOption("step1|derivative");
    await editor.getByRole("button", { name: "Save workflow" }).click();
    await editor.getByRole("button", { name: "New workflow" }).click();
    await editor.getByRole("combobox", { name: "Saved workflows" })
      .selectOption({ label: "Derivative to roots" });
    await expect(editor.getByRole("combobox", { name: "Connect step2 a" }))
      .toHaveValue("step1|derivative");
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText("step2 · graph2d.roots.quadratic · completed");
    await editor.getByRole("button", { name: "Save run and results" }).click();
    await expect(editor.getByRole("status")).toContainText("Saved 2 results");
    await expect(editor).toContainText("Experiment, run, and evidence retained");
    await panel.getByRole("button", { name: "Operations", exact: true }).click();
    await panel.getByTestId("scientific-capabilities-module").selectOption("graph2d");
    await panel.getByTestId("available-operation-graph2d.roots.quadratic")
      .getByRole("button", { name: /Real roots of a quadratic/ }).click();
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Results" }).click();
    await expect(panel.getByTestId("scientific-inventory-results"))
      .toContainText("Derivative to roots");
    await expect(panel.getByTestId("scientific-inventory-results"))
      .toContainText("metric.graph2d.roots.quadratic.discriminant");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("workflow graph branches and joins nodes entered out of execution order", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Workflow" }).click();
    const editor = panel.getByTestId("scientific-workflow-editor");
    await editor.locator("summary").first().click();
    const selector = editor.getByRole("combobox", { name: "Workflow operation" });
    for (const operationId of ["graph2d.extrema.quadratic", "graph2d.roots.quadratic",
      "graph2d.roots.quadratic", "geometry.distance.euclidean"]) {
      await selector.selectOption(operationId);
      await editor.getByRole("button", { name: "Add step" }).click();
    }
    await editor.getByRole("combobox", { name: "Connect step2 a" })
      .selectOption("step4|distance");
    await editor.getByRole("combobox", { name: "Connect step3 a" })
      .selectOption("step4|distance");
    await editor.getByRole("combobox", { name: "Connect step1 a" })
      .selectOption("step2|discriminant");
    await editor.getByRole("combobox", { name: "Connect step1 b" })
      .selectOption("step3|discriminant");
    await expect(editor.locator(".scientific-workflow-edges path")).toHaveCount(4);
    const [left, right] = await Promise.all([1, 2].map(index => editor
      .locator(".scientific-workflow-node").nth(index)
      .evaluate(element => (element as HTMLElement).style.left)));
    expect(left).toBe(right);
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText(
      "step1 · graph2d.extrema.quadratic · completed", { timeout: 30_000 });
    await editor.getByRole("button", { name: "Save run and results" }).click();
    await expect(editor).toContainText("Saved 4 results");
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("guided and graph views share targeted execution, reuse, fork and run comparison", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "Workflow" }).click();
    const editor = panel.getByTestId("scientific-workflow-editor");
    await editor.locator("summary").first().click();
    await editor.getByRole("textbox", { name: "Workflow name" }).fill("Two methods");
    await editor.getByRole("combobox", { name: "Workflow operation" })
      .selectOption("geometry.distance.euclidean");
    await editor.getByRole("button", { name: "Add step" }).click();
    await editor.getByRole("button", { name: "Add step" }).click();
    await editor.getByRole("textbox", { name: "Step 1 subflow group" }).fill("methodA");
    await editor.getByRole("button", { name: "Guided view" }).click();
    await expect(editor.getByLabel("Guided workflow")).toContainText("Subflow: methodA");
    await editor.getByLabel("Guided workflow").getByText("Subflow: methodA").click();
    await editor.getByRole("button", { name: "Dry run" }).click();
    await expect(editor.getByRole("status")).toContainText("Preflight: 2 nodes checked");
    await editor.getByRole("combobox", { name: "Selected workflow node" }).selectOption("step1");
    await editor.getByRole("button", { name: "Run selected node" }).click();
    await expect(editor.getByRole("status")).toContainText("step1 · geometry.distance.euclidean · completed",
      { timeout: 30_000 });
    await expect(editor.getByRole("button", { name: "Save run and results" })).toBeDisabled();
    await editor.getByRole("button", { name: "Run missing" }).click();
    await expect(editor.getByRole("status")).toContainText("step1 · geometry.distance.euclidean · completed (reused)",
      { timeout: 30_000 });
    await editor.getByRole("button", { name: "Save run and results" }).click();
    await editor.getByRole("button", { name: "Fork workflow" }).click();
    await expect(editor.getByRole("textbox", { name: "Workflow name" })).toHaveValue("Two methods fork");
    await editor.getByRole("button", { name: "Dependency graph" }).click();
    await expect(editor.getByLabel("Workflow graph", { exact: true })).toContainText("step2");
    await editor.getByRole("checkbox", { name: "Skip unchanged" }).check();
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText("step2 · geometry.distance.euclidean · completed (reused)",
      { timeout: 30_000 });
    await editor.getByRole("button", { name: "Save run and results" }).click();
    await editor.getByText("Compare saved runs").click();
    await editor.getByRole("combobox", { name: "First workflow run" }).selectOption({ index: 1 });
    await editor.getByRole("combobox", { name: "Second workflow run" }).selectOption({ index: 2 });
    await expect(editor.getByText("step1: same output")).toBeVisible();
    await editor.getByText("step1: same output").click();
    await expect(editor.getByText("step1: same output").locator("..")
      .locator(".scientific-workflow-run-pair section")).toHaveCount(2);
    await editor.getByRole("button", { name: "New workflow" }).click();
    await editor.getByRole("combobox", { name: "Saved workflows" })
      .selectOption({ label: "Two methods fork" });
    await editor.getByRole("button", { name: "Run missing" }).click();
    await expect(editor.getByRole("status")).toContainText("step2 · geometry.distance.euclidean · completed (reused)",
      { timeout: 30_000 });
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("a module operation opens the workflow editor and computes", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await ctx.page.getByTestId("scientific-capabilities-module").selectOption("number-theory");
    await ctx.page.getByTestId("available-operation-number-theory.modular-inverse.compute")
      .getByRole("button", { name: "Add to workflow" }).click();
    const editor = ctx.page.getByTestId("scientific-workflow-editor");
    await expect(editor).toHaveAttribute("open", "");
    await expect(editor.getByRole("textbox", { name: "Step 1 input" })).toHaveValue(
      /"value": 3/);
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText(
      "step1 · number-theory.modular-inverse.compute · completed", { timeout: 30_000 });
    await editor.getByText("step1 · number-theory.modular-inverse.compute · completed").click();
    await expect(editor).toContainText('"inverse": 4');
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("a newly catalogued Graph 2D capability executes from the panel", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    await ctx.page.getByTestId("scientific-capabilities-module").selectOption("graph2d");
    await ctx.page.getByTestId("available-operation-graph2d.extrema.quadratic")
      .getByRole("button", { name: "Add to workflow" }).click();
    const editor = ctx.page.getByTestId("scientific-workflow-editor");
    await expect(editor).toHaveAttribute("open", "");
    await editor.getByRole("button", { name: "Run workflow" }).click();
    await expect(editor.getByRole("status")).toContainText(
      "step1 · graph2d.extrema.quadratic · completed", { timeout: 30_000 });
    await editor.getByText("step1 · graph2d.extrema.quadratic · completed").click();
    await expect(editor).toContainText('"kind": "minimum"');
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("capability browsing stays in a right dock and supports search and display modes", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await ctx.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1600, 900));
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-surfaces").click();
    await ctx.page.getByTestId("scientific-capabilities-toggle").click();
    const panel = ctx.page.getByTestId("scientific-capabilities-panel");
    const bounds = await panel.evaluate(element => {
      const box = element.getBoundingClientRect();
      return { x: box.x, width: box.width, height: box.height,
        position: getComputedStyle(element).position };
    });
    expect(bounds.position).toBe("fixed");
    expect(bounds.x).toBeGreaterThan(600);
    expect(bounds.width).toBeLessThan(700);
    expect(bounds.height).toBeLessThan(900);
    await expect(panel.getByRole("button", { name: "Close capabilities" })).toBeVisible();
    await panel.getByRole("button", { name: "Expand capabilities" }).click();
    await expect.poll(() => panel.evaluate(element => element.getBoundingClientRect().width))
      .toBeGreaterThan(bounds.width);
    await panel.getByRole("button", { name: "Narrow capabilities" }).click();
    await panel.getByRole("textbox", { name: "Search capabilities" }).fill("spherical cap area");
    await expect(ctx.page.getByTestId("available-operation-surface.area.spherical-cap"))
      .toBeVisible();
    await expect(ctx.page.getByTestId("available-operation-surface.curvature.compute"))
      .toHaveCount(0);
    await expect(panel.getByRole("complementary", { name: "Capability inspector" }))
      .toContainText("Spherical cap area");
    await panel.getByRole("navigation", { name: "Operation details" })
      .getByRole("button", { name: "API" }).click();
    await expect(panel.getByRole("complementary", { name: "Capability inspector" }))
      .toContainText("surface.area.spherical-cap");
    await panel.getByRole("button", { name: "Cards" }).click();
    await expect(panel.locator(".scientific-capabilities-list")).toHaveClass(/mode-cards/);
    await panel.getByRole("button", { name: "Reference" }).click();
    await expect(panel.locator(".scientific-capabilities-list")).toHaveClass(/mode-reference/);
    await ctx.page.getByTestId("available-operation-surface.area.spherical-cap")
      .getByRole("button", { name: /Spherical cap area/ }).click();
    await expect(panel.getByRole("complementary", { name: "Capability inspector" }))
      .toContainText("Spherical cap area");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
