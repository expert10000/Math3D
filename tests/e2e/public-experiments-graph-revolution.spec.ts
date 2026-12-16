import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import type { Math3DProject } from "@math3d/core";
import { savedGraphDocument } from "./helpers/graphAuthoring";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("browses and runs a public experiment in the desktop Gallery", async () => {
  const app = await launchSurfaceApp({}, undefined, 90000);
  try {
    const page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const id = "32f83e0d1b3c453cb11acdf1696b342f";
    const listing = { id, title: "Public parabola", description: "Evaluate a derivative.", publishedAt: Date.now() };
    const experiment = {
      format: "math3d-experiment", version: 1, title: listing.title, theory: listing.description,
      controls: [], actions: [], plot: { min: -2, max: 2, rows: 5, curves: [{ label: "Parabola", expression: "x^2", when: "" }] },
      calculations: [{ label: "Slope at 1", kind: "derivative", expression: "x^2", from: "1", to: "" }],
      iteration: null, exercises: [], scene: null,
    };
    await page.route(/https:\/\/app\.math3dlab\.com\/api\/experiments(?:\?|\/|$)/, async route => {
      const url = new URL(route.request().url());
      await route.fulfill({ json: url.pathname.endsWith(id) ? { ...listing, experiment } : { entries: [listing], cursor: null },
        headers: { "access-control-allow-origin": "*" } });
    });
    await page.getByTestId("projects-toggle").click();
    await page.getByTestId("project-explorer-panel").getByRole("button", { name: "Experiments", exact: true }).click();
    const gallery = page.getByTestId("math-experiments");
    await gallery.getByRole("button", { name: "Public Gallery", exact: true }).click();
    const card = gallery.getByRole("article").filter({ hasText: listing.title });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Run worksheet" }).click();
    await expect(gallery.getByRole("table", { name: "Analysis results" }).getByRole("row", { name: /Slope at 1/ })).toContainText("2");
    await expect(gallery.getByRole("link", { name: "Public worksheet link" })).toHaveAttribute("href", `https://app.math3dlab.com/?experiment=${id}`);
    await expect(gallery.getByRole("button", { name: "Download definition" })).toBeVisible();
  } finally { await closeSurfaceApp(app); }
});

test("reopens the recorded torus Graph profile after regenerating a linked revolution", async () => {
  test.setTimeout(240_000);
  const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
  let app: LaunchedSurfaceApp | null = await launchSurfaceApp({}, undefined, 90000);
  try {
    let page = app.page;
    await resetSurfaceAppState(page);
    await page.setViewportSize({ width: 1500, height: 1050 });
    await page.getByTestId("workspace-nav-graphs").click();
    const more = page.locator("details.graph2d-toolbar-menu");
    await more.locator("summary").click();
    await more.getByRole("button", { name: "Load torus profile" }).click();
    const promotions = page.getByRole("region", { name: "Graph promotions", exact: true });
    await expect(promotions.getByTestId("graph-profile-derivatives")).toBeVisible();
    await promotions.getByRole("button", { name: "Save linked revolution project" }).click();
    const surface = page.getByTestId("document-viewport").filter({ visible: true });
    await expect(surface).toHaveAttribute("data-view", "surface", { timeout: 45_000 });
    const before = await surface.getAttribute("data-document-id");
    if (!before) throw new Error("Missing first linked Surface.");
    await expect(page.getByTestId("project-saved-mesh-results")).toContainText("Gaussian K average");
    await page.getByText("Surface slices and level sets", { exact: true }).click();
    await page.getByRole("button", { name: "Compute section" }).click();
    await expect(page.getByRole("img", { name: "Plane section x = 0" })).toBeVisible();
    await page.getByRole("button", { name: "Open source Graph", exact: true }).click();
    await more.locator("summary").click();
    await more.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    const radius = parameters.getByRole("region", { name: "Parameter radius", exact: true }).getByLabel("radius preview value");
    await radius.fill("0.65");
    await parameters.getByRole("button", { name: "Apply preview value" }).click();
    await parameters.getByTestId("graph2d-parameters-close").click();
    await promotions.getByRole("button", { name: "Regenerate linked study" }).click();
    await expect(surface).toHaveAttribute("data-view", "surface", { timeout: 45_000 });
    await expect(surface).not.toHaveAttribute("data-document-id", before);
    const after = await surface.getAttribute("data-document-id");
    if (!after) throw new Error("Missing regenerated Surface.");
    const saved: Math3DProject = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(saved.workspace.entries.filter(entry => entry.module === "mesh")).toHaveLength(2);
    expect(saved.workspace.results.filter(result => result.provenance.operation.type === "mesh.saved.curvature")).toHaveLength(2);
    const graphEntry = saved.workspace.entries.find(entry => entry.module === "graph2d")!;
    const currentGraph = savedGraphDocument(graphEntry);
    const profile = currentGraph.source.objects.find(object => object.id === currentGraph.selection.objectId);
    if (profile?.kind !== "parametric") throw new Error("Missing saved torus profile.");
    expect(core.graph2DProfileJet(currentGraph, profile, 0)?.position).toEqual([.65, 2]);

    const profileDir = app.profileDir;
    await app.app.close();
    app = await launchSurfaceApp({}, profileDir, 90000);
    page = app.page;
    await page.setViewportSize({ width: 1500, height: 1050 });
    await openLastSavedProject(page);
    const viewport = page.getByTestId("document-viewport").filter({ visible: true });
    const panel = page.getByTestId("project-explorer-panel");
    const projectStatus = panel.getByTestId("project-message");
    await expect(projectStatus).toContainText("Opened supported project workspace", { timeout: 45_000 });
    const openSurface = async (id: string) => {
      if (!await panel.isVisible()) await page.getByTestId("projects-toggle").click();
      const chooser = panel.getByTestId("project-viewer-document");
      if (await chooser.isVisible()) await chooser.selectOption(id);
      else {
        const open = panel.getByTestId(`project-open-${id}`);
        if (!await open.isVisible()) {
          if (await panel.getAttribute("data-project-placement")) await panel.getByTestId("project-gallery-layout-toggle").click();
          await panel.getByTestId("project-detail-tab-documents").click();
        }
        await open.click();
      }
      if (await panel.isVisible()) await panel.getByRole("button", { name: "Close project explorer" }).click();
      await expect(viewport).toHaveAttribute("data-document-id", id);
    };
    const link = page.getByRole("button", { name: "Open source Graph", exact: true });
    await openSurface(before);
    await link.click();
    const recorded = page.getByRole("region", { name: "Recorded Graph profile" });
    await expect(recorded).toContainText("Read-only");
    await expect(recorded.getByLabel("Recorded profile parameter")).toHaveValue("0");
    await expect(recorded.getByLabel("Recorded profile point")).toHaveText("(1, 2)");
    await expect(viewport).toHaveAttribute("data-document-id", before);
    await openSurface(after);
    await link.click();
    await expect(page.getByTestId("graphs-workspace")).toBeVisible();
    const newPromotions = page.getByRole("region", { name: "Graph promotions", exact: true });
    await newPromotions.getByLabel("Profile parameter", { exact: true }).fill("0");
    const derivatives = newPromotions.getByTestId("graph-profile-derivatives");
    await expect(derivatives).toBeVisible();
    await expect(derivatives).toContainText("(0, 0.65)");

    // Keep the latest Graph checkpoint and the archived Mesh buffers, while dropping Graph history.
    const checkpointOnly = core.replaceMath3DProjectWorkspace(saved, core.createMixedWorkspaceDocument({
      ...saved.workspace, entries: saved.workspace.entries.map(entry =>
        entry === graphEntry ? { ...entry, checkpoint: currentGraph, replay: null } : entry),
    }));
    await page.evaluate(({ id, bytes }) => {
      localStorage.setItem("math3d.project.v1", bytes);
      localStorage.setItem(`math3d.project.v1.payload.${id}`, bytes);
    }, { id: saved.identity.id, bytes: core.serializeMath3DProject(checkpointOnly) });
    await page.reload();
    await openLastSavedProject(page);
    await expect(projectStatus).toContainText("Opened supported project workspace", { timeout: 45_000 });
    await openSurface(before);
    await link.click();
    await expect(page.getByText(/^Recorded Graph revision \d+ is unavailable\.$/)).toBeVisible();
    await expect(recorded).toHaveCount(0);
    await expect(viewport).toHaveAttribute("data-document-id", before);
  } finally { await closeSurfaceApp(app); }
});
