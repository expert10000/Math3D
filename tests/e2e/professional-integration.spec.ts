import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, openLastSavedProject, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("bent tube wall profiles return from Graph to the same physical station and wall face", async () => {
  test.setTimeout(120000);
  let ctx = await launchSurfaceApp();
  try {
    let { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("open-study-gallery").click();
    const gallery = page.getByTestId("study-gallery");
    await gallery.getByRole("button", { name: "Geometry", exact: true }).click();
    await gallery.getByTestId("launch-geometry-bend").click();
    const strip = page.getByTestId("study-strip");
    const next = strip.getByTestId("study-next");
    await expect(next).toContainText("Path");
    await next.click();
    await expect(page.getByLabel("Bend radius", { exact: true })).toHaveValue("1.3");
    for (const phase of ["Bend", "Compare", "Review", "Apply"]) {
      await expect(next).toContainText(phase);
      await next.click();
    }

    await page.getByTestId("geometry-mesh-flow").click();
    const flow = page.getByTestId("mesh-flow");
    await flow.getByTestId("flow-next").click();
    await flow.getByTestId("flow-next").click();
    await flow.getByRole("button", { name: "Analysis", exact: true }).click();
    const analysis = flow.getByTestId("flow-analysis");
    const station = analysis.getByTestId("route-station");
    await analysis.getByRole("button", { name: /^Straight/ }).click();
    await expect(station).toContainText("Centerline κ = 0 u⁻¹");
    await analysis.getByRole("button", { name: /^Bend/ }).click();
    const text = await station.innerText();
    expect(Number(text.match(/Centerline κ = ([\d.]+)/)?.[1])).toBeCloseTo(1 / 1.3, 3);
    const bend = await station.getByRole("slider", { name: "Tube section" }).inputValue();

    const faces = new Set<string>();
    for (const wall of ["Outer", "Inner"]) {
      const profile = analysis.getByTestId("route-profile");
      await profile.getByLabel("Wall").selectOption(wall);
      await profile.getByRole("button", { name: "Plot section profile in Graph" }).click();
      const link = page.getByTestId("study-profile-return");
      const reading = await link.getByRole("status").innerText();
      const face = reading.match(/Face (\d+)/)?.[1];
      expect(face).toBeDefined();
      faces.add(face!);
      await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
      await expect(analysis.getByLabel("Inspect triangle")).toHaveValue(face!);
      await expect(station.getByRole("slider", { name: "Tube section" })).toHaveValue(bend);
    }
    expect(faces.size).toBe(2);
    const savedFace = await analysis.getByLabel("Inspect triangle").inputValue();
    await flow.getByRole("button", { name: "Geometry", exact: true }).click();
    await expect(flow).toHaveAttribute("data-step", "geometry");
    await expect(flow.getByTestId("flow-summary")).toContainText(/Bent tube/i);
    await flow.getByRole("button", { name: "Close workflow" }).click();
    await page.getByTestId("workspace-nav-graphs").click();
    const link = page.getByTestId("study-profile-return");
    await expect(link.getByRole("status")).toContainText(`Face ${savedFace}`);
    await page.getByTestId("projects-toggle").click();
    const projects = page.getByTestId("project-explorer-panel");
    await projects.getByTestId("project-new").click();
    await projects.getByTestId("project-title").fill("Bent tube profile without an active Mesh flow");
    await projects.getByTestId("project-save").click();
    await expect(projects.getByTestId("project-message")).toContainText("Saved");

    await ctx.app.close();
    ctx = await launchSurfaceApp({}, ctx.profileDir);
    page = ctx.page;
    await openLastSavedProject(page);
    await page.getByTestId("workspace-nav-graphs").click();
    const reopened = page.getByTestId("study-profile-return");
    await expect(reopened.getByRole("status")).toContainText(`Face ${savedFace}`);
    await reopened.getByRole("button", { name: "Show in Mesh analysis" }).click();
    const restored = page.getByTestId("flow-analysis");
    await expect(restored.getByLabel("Inspect triangle")).toHaveValue(savedFace);
    await expect(restored.getByTestId("route-station").getByRole("slider", { name: "Tube section" })).toHaveValue(bend);
  } finally {
    await closeSurfaceApp(ctx);
  }
});

test("a sampled Curve tube returns from an exact Graph slab to the Mesh cut and Curves", async () => {
  test.setTimeout(120000);
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    const study = page.getByTestId("module-study");
    const stage = (module: string, name: RegExp) => study.getByRole("navigation", { name: module + " study steps" })
      .getByRole("button", { name });
    await page.getByRole("button", { name: "Curves", exact: true }).first().click();
    await page.getByTestId("open-module-study").click();
    await study.getByLabel("Curve source").selectOption("circle2d");
    await stage("Curves", /Sweep/).click();
    await study.getByRole("button", { name: "Open snapshot in Mesh" }).click();
    await page.getByTestId("open-module-study").click();
    await stage("Mesh", /Volume by sections/).click();

    const shell = study.getByText("Oriented shell (u³)", { exact: true }).locator("..").locator("dd");
    const facetedVolume = 96 * Math.sin(2 * Math.PI / 96) * 6 * Math.sin(2 * Math.PI / 12) * .08 ** 2;
    await expect.poll(async () => Number(await shell.innerText())).toBeCloseTo(facetedVolume, 6);
    const analyticalVolume = 2 * Math.PI ** 2 * .08 ** 2;
    expect(analyticalVolume - facetedVolume).toBeLessThan(.006);
    await study.getByRole("button", { name: "Plot sections in Graph" }).click();
    const link = page.getByTestId("study-profile-return");
    const sample = link.getByLabel("Linked study sample");
    await sample.press("Home");
    await sample.press("ArrowRight");
    await expect(link.getByRole("status")).toContainText("Slab 2");
    await link.getByRole("button", { name: "Show in Mesh analysis" }).click();
    await expect(study.getByRole("slider", { name: "Section midpoint" })).toHaveValue("1");
    await study.getByRole("button", { name: "Inspect this cut" }).click();
    await expect(study.getByRole("spinbutton", { name: "Height (%) value" })).toHaveValue("9.375");
    await study.getByRole("button", { name: "Open path in Curves" }).click();
    await page.getByTestId("open-module-study").click();
    await expect(study.getByRole("heading", { name: "Recorded path" })).toBeVisible();
  } finally {
    await closeSurfaceApp(ctx);
  }
});
