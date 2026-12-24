import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
async function open(page: Page, graph = false) {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  if (graph) {
    await page.getByTestId("workspace-nav-graphs").click();
    const g = page.getByTestId("graphs-workspace");
    await g.getByLabel("Graph toolstrip").selectOption("Panel");
    await g.getByRole("button", { name: "Study · Sections" }).click();
  } else {
    await page.getByTestId("workspace-nav-kernel-lab").click();
    const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
    await lab
      .getByRole("toolbar", { name: "Kernel Lab tools" })
      .getByRole("button", { name: "Notebook", exact: true })
      .click();
    await lab.getByText("Sections and continuation", { exact: true }).click();
  }
  await page.getByText("Closed mesh volume check", { exact: true }).click();
  return page.getByRole("region", { name: "Closed mesh volume study" });
}
async function study(page: Page, fixture: string, graph = true) {
  const parent = await open(page, graph);
  await parent.getByLabel("Closed mesh fixture").selectOption(fixture);
  await parent.getByText("Indexed mesh studies", { exact: true }).click();
  return parent.getByRole("region", { name: "Indexed mesh studies" });
}
async function restore(page: Page, fresh: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save indexed study", exact: true }).click();
  const buffer = await readFile(await (await download).path());
  const view = await study(fresh, "box", false);
  await fresh.context().setOffline(true);
  await view
    .getByLabel("Reopen indexed study")
    .setInputFiles({ name: "study.json", mimeType: "application/json", buffer });
  await expect(view).toContainText("Archive recomputed");
  return view;
}
test("MK-I154–157 GC-151–156 GUX-97–102 inspect and replay a torus generator", async ({ page, browser }) => {
  const view = await study(page, "torus");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-betti")).toContainText("(1, 2, 1)");
  await view.getByLabel("Mesh edge path").selectOption("2");
  const trace = await view.getByTestId("mesh-path").innerText();
  await expect(view.getByTestId("mesh-trace")).toHaveCount(1);
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const second = await restore(page, fresh);
    await expect(second.getByLabel("Mesh edge path")).toHaveValue("2");
    await expect(second.getByTestId("mesh-path")).toHaveText(trace);
  } finally {
    await fresh.close();
  }
});
test("MK-I158–161 GC-157–162 GUX-103–108 inspect curvature and preserve unavailable boundary samples", async ({
  page,
  browser,
}) => {
  const view = await study(page, "tube");
  await view.getByLabel("Indexed study method").selectOption("Curvature");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-curvature")).toContainText("8 boundary vertices");
  await expect(view.getByRole("table", { name: "Gauss–Bonnet check" })).toBeVisible();
  await view.getByLabel("Mesh study series").selectOption("2");
  await view.locator('[data-vertex="4"]').click();
  await expect(view.getByTestId("vertex-readout")).toContainText("Vertex 4 · unavailable");
  await expect(view.getByRole("button", { name: "Plot mesh study in Graph" })).toBeDisabled();
  const dl = page.waitForEvent("download");
  await view.getByRole("button", { name: "Download mesh study CSV" }).click();
  expect(await readFile(await (await dl).path(), "utf8")).toContain("1/u²,4,,unavailable");
  const fresh = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const second = await restore(page, fresh);
    await expect(second.getByLabel("Mesh study series")).toHaveValue("2");
    await expect(second.getByTestId("vertex-readout")).toContainText("Vertex 4 · unavailable");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Mesh study series").selectOption("1");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
});
test("MK-I162–165 GC-163–168 GUX-109–114 inspect Neumann heat and restore a selected mode", async ({
  page,
  browser,
}) => {
  const view = await study(page, "torus");
  await view.getByLabel("Indexed study method").selectOption("Heat");
  await view.getByLabel("Heat source vertex").fill("4");
  await view.getByLabel("Diffusion time").fill("1");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-heat")).toContainText("Vertex 4 · t = 1 · mass 1.0000000");
  await expect(view.locator("[data-vertex]")).toHaveCount(48);
  await view.getByLabel("Mesh study series").selectOption("2");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  await view.getByLabel("Mesh study series").selectOption("5");
  await view.getByLabel("Study sample").press("ArrowRight");
  await expect(view.getByTestId("mesh-sample")).toContainText("Eigenmode 1");
  await expect(view.getByTestId("vertex-readout")).toContainText("Vertex 1 ·");
  const fresh = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const second = await restore(page, fresh);
    await expect(second.getByLabel("Heat source vertex")).toHaveValue("4");
    await expect(second.getByLabel("Diffusion time")).toHaveValue("1");
    await expect(second.getByLabel("Mesh study series")).toHaveValue("5");
    await expect(second.getByTestId("vertex-readout")).toContainText("Vertex 1 ·");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Diffusion time").fill("-1");
  await expect(view.getByTestId("mesh-heat")).toHaveCount(0);
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view).toContainText("nonnegative finite time");
  await expect(view.getByRole("button", { name: "Save indexed study" })).toHaveCount(0);
});
test("MK-I166–169 GC-169–174 GUX-115–120 compare a route and restore the selected step", async ({
  page,
  browser,
}) => {
  const view = await study(page, "box");
  await view.getByLabel("Indexed study method").selectOption("Path");
  await view.getByLabel("Start vertex").fill("1");
  await view.getByLabel("End vertex").fill("3");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-route")).toContainText("5.000000 u along 2 edges");
  await view.getByLabel("Mesh study series").selectOption("3");
  await view.getByLabel("Study sample").press("ArrowRight");
  await expect(view.getByTestId("vertex-readout")).toContainText("Vertex 0 · 2");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByTestId("mesh-path")).toHaveText("Vertices 1 → 0 → 3");
    await expect(saved.getByLabel("Start vertex")).toHaveValue("1");
    await expect(saved.getByTestId("vertex-readout")).toContainText("Vertex 0 · 2");
  } finally {
    await fresh.close();
  }
  await view.getByRole("button", { name: "Swap endpoints" }).click();
  await expect(view.getByTestId("mesh-route")).toHaveCount(0);
});
test("MK-I170–173 GC-175–180 GUX-121–126 swap pins and restore a harmonic field", async ({
  page,
  browser,
}) => {
  const view = await study(page, "torus");
  await view.getByLabel("Indexed study method").selectOption("Harmonic");
  await view.getByLabel("End vertex").fill("23");
  await view.getByRole("button", { name: "Swap endpoints" }).click();
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-harmonic")).toContainText("Vertex 23 at 0 V · vertex 0 at 1 V");
  await expect(view.getByTestId("vertex-readout")).toContainText("Vertex 0 · 1 V");
  await view.getByLabel("Mesh study series").selectOption("2");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByLabel("Start vertex")).toHaveValue("23");
    await expect(saved.getByTestId("mesh-sample")).toContainText("Relative residual");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Start vertex").fill("0");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view).toContainText("distinct pins");
  await expect(view.getByTestId("mesh-harmonic")).toHaveCount(0);
});
test("MK-I174–177 GC-181–186 GUX-127–132 inspect and replay the heat estimate against edge bounds", async ({
  page,
  browser,
}) => {
  const view = await study(page, "box");
  await view.getByLabel("Indexed study method").selectOption("Distance");
  await view.getByLabel("Start vertex").fill("1");
  await view.getByLabel("End vertex").fill("3");
  await view.getByLabel("Heat time factor").fill("1.5");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("mesh-distance")).toContainText("Vertex 1 → 3 · heat estimate");
  await expect(view).toContainText("edge route 5.000000 u");
  await view.getByLabel("Mesh study series").selectOption("3");
  await view.getByLabel("Study sample").press("ArrowRight");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const dl = page.waitForEvent("download");
  await view.getByRole("button", { name: "Download mesh study CSV" }).click();
  expect(await readFile(await (await dl).path(), "utf8")).toContain(
    "time_factor,time,heat_residual,poisson_residual",
  );
  const fresh = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByLabel("Heat time factor")).toHaveValue("1.5");
    await expect(saved.getByTestId("mesh-sample")).toContainText("Estimate minus chord");
    await expect(saved.getByTestId("mesh-path")).toHaveText("Vertices 1 → 0 → 3");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Heat time factor").fill("0");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view).toContainText("positive heat time factor");
  await expect(view.getByTestId("mesh-distance")).toHaveCount(0);
});
test("MK-I178–181 GC-187–192 GUX-133–138 link a harmonic contour to its original faces offline", async ({
  page,
  browser,
}) => {
  const view = await study(page, "box");
  await view.getByLabel("Indexed study method").selectOption("Contour");
  await view.getByLabel("Contour level (V)").fill("0.35");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("contour-report")).toContainText("5 segments");
  await expect(view.getByTestId("contour-overlay").locator("line")).toHaveCount(5);
  await view.getByLabel("Mesh study series").selectOption("1");
  await view.getByLabel("Study sample").press("ArrowRight");
  const face = await view.getByTestId("contour-face").innerText();
  expect(face).toContain("Segment 1");
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByTestId("contour-face")).toHaveText(face);
    await expect(saved.getByLabel("Contour level (V)")).toHaveValue("0.35");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Contour level (V)").fill("1");
  await expect(view.getByTestId("contour-report")).toHaveCount(0);
});
test("MK-I182–185 GC-193–198 GUX-139–144 inspect cumulative area and restore a clipped surface", async ({
  page,
  browser,
}) => {
  const view = await study(page, "box");
  await view.getByLabel("Indexed study method").selectOption("AreaProfile");
  await view.getByLabel("Profile intervals").fill("8");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("area-profile")).toContainText("52.00000 u² · 9 levels");
  await view.getByLabel("Mesh study series").selectOption("2");
  await view.getByLabel("Study sample").press("ArrowRight");
  await expect(view.getByTestId("area-level")).toContainText("0.125000 V");
  expect(await view.getByTestId("area-overlay").locator("polygon").count()).toBeGreaterThan(0);
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({ baseURL: new URL(page.url()).origin });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByTestId("area-level")).toHaveText(
      await view.getByTestId("area-level").innerText(),
    );
    await expect(saved.getByLabel("Profile intervals")).toHaveValue("8");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Profile intervals").fill("129");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view).toContainText("2 to 128");
});
test("MK-I186–189 GC-199–204 GUX-145–150 select an equal-area band and replay it offline", async ({
  page,
  browser,
}) => {
  const view = await study(page, "box");
  await view.getByLabel("Indexed study method").selectOption("Bands");
  await view.getByLabel("Number of bands").fill("4");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view.getByTestId("bands-report")).toContainText("4 bands · target 13.00000 u²");
  await view.getByLabel("Mesh study series").selectOption("1");
  await view.getByLabel("Study sample").press("ArrowRight");
  await expect(view.getByTestId("band-readout")).toContainText("Band 2");
  expect(await view.getByTestId("band-overlay").locator("polygon").count()).toBeGreaterThan(0);
  const dl = page.waitForEvent("download");
  await view.getByRole("button", { name: "Download mesh study CSV" }).click();
  expect(await readFile(await (await dl).path(), "utf8")).toContain(
    "lower_V,upper_V,band_area,area_error,bisections",
  );
  await view.getByRole("button", { name: "Plot mesh study in Graph" }).click();
  await expect(view).toContainText("Mesh study added to Graph");
  const fresh = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 412, height: 846 },
  });
  try {
    const saved = await restore(page, fresh);
    await expect(saved.getByTestId("band-readout")).toHaveText(
      await view.getByTestId("band-readout").innerText(),
    );
    await expect(saved.getByLabel("Number of bands")).toHaveValue("4");
  } finally {
    await fresh.close();
  }
  await view.getByLabel("Number of bands").fill("33");
  await view.getByRole("button", { name: "Run mesh study" }).click();
  await expect(view).toContainText("2 to 32");
  await expect(view.getByTestId("bands-report")).toHaveCount(0);
});

test("B20–B22 select output faces and export indexed patches", async ({ page }) => {
  const view = await study(page, "box");
  for (const mode of ["Split", "Extract", "Mirror"]) {
    await view.getByLabel("Indexed study method").selectOption(mode);
    await view.getByRole("button", { name: "Run mesh study" }).click();
    await expect(view.getByTestId("part-face")).toContainText("source face");
    const download = page.waitForEvent("download");
    await view.getByRole("button", { name: "Download selected surface OBJ" }).click();
    expect(await readFile(await (await download).path(), "utf8")).toContain("# source_face ");
  }
});
