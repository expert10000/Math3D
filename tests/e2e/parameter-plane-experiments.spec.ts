import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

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
