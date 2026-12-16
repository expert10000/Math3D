import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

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

test("saves the linked torus project and regenerates it from a changed Graph profile", async () => {
  const app = await launchSurfaceApp({}, undefined, 90000);
  try {
    const page = app.page;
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
    await expect(page.getByTestId("project-saved-mesh-results")).toContainText("Gaussian K average");
    await page.getByText("Surface slices and level sets", { exact: true }).click();
    await page.getByRole("button", { name: "Compute section" }).click();
    await expect(page.getByRole("img", { name: "Plane section x = 0" })).toBeVisible();
    await page.getByRole("button", { name: "Open source Graph", exact: true }).click();
    await more.locator("summary").click();
    await more.getByTestId("graph2d-parameters-open").click();
    const parameters = page.getByTestId("graph2d-parameters");
    await parameters.getByRole("region", { name: "Parameter radius", exact: true }).getByRole("slider").press("Home");
    await parameters.getByRole("button", { name: "Apply preview value" }).click();
    await parameters.getByTestId("graph2d-parameters-close").click();
    await promotions.getByRole("button", { name: "Regenerate linked study" }).click();
    await expect(surface).toHaveAttribute("data-view", "surface", { timeout: 45_000 });
    await expect(surface).not.toHaveAttribute("data-document-id", before!);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project.v1")!));
    expect(saved.workspace.entries.filter((entry: { module: string }) => entry.module === "mesh")).toHaveLength(2);
    expect(saved.workspace.results.filter((result: { provenance: { operation: { type: string } } }) => result.provenance.operation.type === "mesh.saved.curvature")).toHaveLength(2);
  } finally { await closeSurfaceApp(app); }
});
