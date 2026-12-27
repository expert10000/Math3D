import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("a repaired connection compares physical stations and retains its exact Graph return", async () => {
  test.setTimeout(150000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-geometry").click();
    await page.getByTestId("geometry-viewer-box-study").click();
    await page.getByTestId("geometry-box-study").getByRole("button", { name: /^Create & split/ }).click();
    await page.getByTestId("geometry-viewer-studies").click();
    await page.getByTestId("route-ports").click();

    const panel = page.getByTestId("viewer-study-panel");
    for (const [index, port] of ["Inlet", "Outlet"].entries()) {
      await panel.getByText("By triangle ID", { exact: true }).nth(index).click();
      const part = panel.getByLabel(`${port} part`, { exact: true });
      const values = await part.locator("option").evaluateAll(options => options.map(option => (option as HTMLOptionElement).value));
      expect(values.length).toBeGreaterThanOrEqual(2);
      await part.selectOption(values[index]);
      await panel.getByLabel(`${port} triangle`, { exact: true }).fill("8");
      await panel.getByRole("button", { name: `Use ${port.toLowerCase()}`, exact: true }).click();
    }
    for (const phase of [/^Waypoint/, /^Section/, /^Review/, /^Apply study/]) {
      await panel.getByRole("button", { name: phase }).click();
    }

    await page.getByTestId("geometry-mesh-flow").click();
    const flow = page.getByTestId("mesh-flow");
    await flow.getByTestId("flow-next").click();
    await flow.getByTestId("flow-next").click();
    await flow.getByRole("button", { name: "Analysis", exact: true }).click();
    const analysis = flow.getByTestId("flow-analysis");
    await analysis.getByRole("button", { name: /^Bend/ }).click();
    await flow.getByRole("button", { name: "Geometry", exact: true }).click();

    await page.getByTestId("geometry-viewer-studies").click();
    const browser = page.getByTestId("study-browser");
    await browser.getByText("Move connected part", { exact: true }).click();
    await browser.getByLabel("Move Y", { exact: true }).fill("0.4");
    await browser.getByRole("button", { name: "Preview move and repair" }).click();
    await panel.getByRole("button", { name: /^Replace result/ }).click();
    await page.getByRole("button", { name: "Close Measure body" }).click();
    await flow.getByTestId("refresh-analysis").click();
    const comparison = analysis.getByRole("region", { name: "Repair comparison" });
    await expect(comparison).toContainText(/Matched (outer|inner) wall · bend/);
    const length = comparison.getByRole("row").filter({ hasText: "Length (u)" });
    const lengths = await length.getByRole("cell").allTextContents();
    const [oldLength, newLength] = lengths.map(Number);
    expect(oldLength).toBeGreaterThan(0);
    expect(newLength).not.toBeCloseTo(oldLength, 4);
    const recorded = await comparison.innerText();

    await analysis.getByRole("button", { name: "Plot section profile in Graph" }).click();
    const link = page.getByTestId("study-profile-return");
    await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await expect(comparison).toHaveText(recorded, { useInnerText: true });
    await flow.getByRole("button", { name: "Geometry", exact: true }).click();

    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new-geometry-mesh").click();
    await projects.getByTestId("project-title").fill("Repaired route evidence");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");
    await page.reload();
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-geometry").click();
    const resumeAnalysis = flow.getByRole("button", { name: "Analysis", exact: true });
    await expect(resumeAnalysis).toBeEnabled();
    await resumeAnalysis.press("Enter");
    await expect(comparison).toHaveText(recorded, { useInnerText: true });
  } finally {
    await closeSurfaceApp(ctx);
  }
});
