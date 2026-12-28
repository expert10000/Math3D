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
    const [oldLength, newLength, lengthChange] = lengths.map(Number);
    expect(oldLength).toBeGreaterThan(0);
    expect(newLength).not.toBeCloseTo(oldLength, 4);
    expect(lengthChange).toBeCloseTo(newLength - oldLength, 3);
    await expect(comparison.getByRole("rowheader", { name: "Relative station (%)" })).toBeVisible();
    const recorded = await comparison.innerText();

    const comparedWall = (await comparison.innerText()).includes("Matched inner wall") ? "Inner" : "Outer";
    await analysis.getByRole("button", { name: "Compare repaired wall in Graph" }).click();
    await expect(page.getByRole("button", { name: new RegExp(`Select ${comparedWall} wall before repair`) }).first()).toBeVisible();
    const link = page.getByTestId("study-profile-return");
    const firstReading = await link.getByRole("status").innerText();
    await link.getByRole("button", { name: "Open profile in Kernel Lab" }).click();
    const notebook = page.getByRole("region", { name: "Linked Graph profile" });
    await expect(notebook.getByRole("rowheader", { name: /before repair.*historical grid/ })).toBeVisible();
    await expect(notebook).toContainText("independent station grid");
    await page.evaluate(() => {
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download !== "linked-study-profile.json") return click.call(this);
        HTMLAnchorElement.prototype.click = click;
        void fetch(this.href).then(response => response.text()).then(text => sessionStorage.setItem("repaired-route-report", text));
      };
    });
    await notebook.getByRole("button", { name: "Download profile evidence" }).click();
    await page.waitForFunction(() => sessionStorage.getItem("repaired-route-report"));
    const archive = await page.evaluate(() => sessionStorage.getItem("repaired-route-report")!);
    await notebook.getByRole("button", { name: "Return to Graph" }).click();
    await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await expect(comparison).toHaveText(recorded, { useInnerText: true });
    const routeProfile = analysis.getByTestId("route-profile");
    await routeProfile.getByLabel("Wall").selectOption(comparedWall);
    await routeProfile.getByRole("slider", { name: "Peak curvature station", exact: true }).press("ArrowRight");
    const inspected = await analysis.getByLabel("Inspect triangle").inputValue();
    await routeProfile.getByRole("button", { name: "Show station in Graph" }).click();
    await expect(link.getByRole("status")).not.toHaveText(firstReading);
    await expect(link.getByRole("status")).toContainText(`Face ${inspected}`);
    await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await flow.getByRole("button", { name: "Geometry", exact: true }).click();

    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new").click();
    await projects.getByTestId("project-title").fill("Repaired route evidence");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");
    await page.context().setOffline(true);
    await page.reload();
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-geometry").click();
    await page.getByRole("button", { name: "Resume Mesh analysis", exact: true }).click();
    await expect(comparison).toHaveText(recorded, { useInnerText: true });
    await page.getByTestId("workspace-nav-graphs").click();
    await link.getByRole("button", { name: "Open profile in Kernel Lab" }).click();
    await expect(notebook.getByRole("rowheader", { name: /before repair.*historical grid/ })).toBeVisible();
    const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
    await lab.getByLabel("Open profile evidence").setInputFiles({ name: "route-comparison.json", mimeType: "application/json",
      buffer: Buffer.from(archive) });
    const snapshot = lab.getByRole("region", { name: "Offline profile snapshot" });
    await expect(snapshot.getByRole("rowheader", { name: /before repair.*historical grid/ })).toBeVisible();
    await expect(snapshot).toContainText("independent station grid");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
