import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("linked Curve profiles export their original samples with the browser offline", async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByRole("button", { name: "Curves", exact: true }).first().click();
  await page.getByTestId("open-module-study").click();
  const study = page.getByTestId("module-study");
  await study.getByLabel("Curve source").selectOption("helix3d");
  await study.getByRole("button", { name: "Plot κ and τ in Graph" }).click();
  const profile = page.getByTestId("study-profile-return");
  const sample = profile.getByRole("slider", { name: "Linked study sample" });
  await sample.press("Home");
  await sample.press("ArrowRight");
  await expect(profile.getByRole("status")).toContainText("Sample 2 / 97");

  await context.setOffline(true);
  const jsonDownload = page.waitForEvent("download");
  await profile.getByRole("button", { name: "Profile JSON" }).click();
  const json = JSON.parse(await readFile(await (await jsonDownload).path(), "utf8"));
  expect(json).toMatchObject({ schema: "math3d.linked-study-evidence/v1",
    origin: { source: "Curves", sourceId: "helix3d", axes: { x: "s (scene-unit)", yUnit: "1/scene-unit" } },
    selection: { kind: "exact", rowId: "row_2", location: expect.closeTo(1 / 96, 12) } });
  expect(json.series).toHaveLength(2);
  expect(json.series.map((series: { rows: unknown[] }) => series.rows.length)).toEqual([97, 97]);

  const csvDownload = page.waitForEvent("download");
  await profile.getByRole("button", { name: "Profile CSV" }).click();
  const csv = await readFile(await (await csvDownload).path(), "utf8");
  expect(csv).toContain('"s (scene-unit)","1/scene-unit"');
  expect(csv).toContain('"sample","exact"\r\n');

  await profile.getByRole("button", { name: "Open profile in Kernel Lab" }).click();
  const notebook = page.getByRole("region", { name: "Linked Graph profile" });
  await expect(notebook).toContainText("Curves · helix3d");
  await expect(notebook).toContainText("Graph selection row_2 · exact");
  await expect(notebook.getByRole("cell", { name: "97", exact: true })).toHaveCount(2);
  const notebookDownload = page.waitForEvent("download");
  await notebook.getByRole("button", { name: "Download profile evidence" }).click();
  expect(JSON.parse(await readFile(await (await notebookDownload).path(), "utf8"))).toEqual(json);
  await notebook.getByRole("button", { name: "Return to Graph" }).click();
  await expect(profile.getByRole("status")).toContainText("Sample 2 / 97");

  await context.setOffline(false);
  await page.reload();
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
  await lab.getByRole("toolbar", { name: "Kernel Lab tools" }).getByRole("button", { name: "Notebook", exact: true }).click();
  await context.setOffline(true);
  await lab.getByLabel("Open profile evidence").setInputFiles({ name: "helix-profile.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(json)) });
  const reopened = lab.getByRole("region", { name: "Offline profile snapshot" });
  await expect(reopened).toContainText("Graph selection row_2 · exact");
  await expect(reopened.getByRole("cell", { name: "97", exact: true })).toHaveCount(2);
  await expect(reopened.getByRole("button", { name: "Return to Graph" })).toHaveCount(0);
  const altered = structuredClone(json);
  altered.series[0].rows[1].y += 1;
  await lab.getByLabel("Open profile evidence").setInputFiles({ name: "invalid-profile.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(altered)) });
  await expect(lab.getByRole("alert").filter({ hasText: "The profile evidence checksum does not match." })).toBeVisible();
  await expect(reopened).toContainText("Graph selection row_2 · exact");
});

test("the native notebook evaluates both stations of an indexed Mesh face", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
  await lab.getByRole("toolbar", { name: "Kernel Lab tools" }).getByRole("button", { name: "Notebook", exact: true }).click();
  await lab.getByText("Session command cells", { exact: true }).click();
  const editor = lab.getByRole("region", { name: "Notebook command 1 editor" });
  const source = editor.getByRole("textbox", { name: "Notebook command 1" });
  await source.fill("M3DMeshFaceStations[{0,2,4,0,4,3},5,{{0,0},{2,3/4},{4,0}},0,{0,1}]");
  await source.press("Control+Enter");
  const result = editor.getByLabel("Command result");
  await expect(result).toContainText("indexed-curve-mesh-face-stations/v1");
  expect(JSON.parse((await result.textContent())!)).toEqual({ method: "indexed-curve-mesh-face-stations/v1", face: 0,
    stations: [{ parameter: 0, fraction: 0 }, { parameter: .75, fraction: .75 }] });
});

test("the native notebook preserves withheld Mesh face curvature and units", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-kernel-lab").click();
  const lab = page.getByRole("region", { name: "Kernel Lab workspace" });
  await lab.getByRole("toolbar", { name: "Kernel Lab tools" }).getByRole("button", { name: "Notebook", exact: true }).click();
  await lab.getByText("Session command cells", { exact: true }).click();
  const editor = lab.getByRole("region", { name: "Notebook command 1 editor" });
  const input = editor.getByRole("textbox", { name: "Notebook command 1" });
  await input.fill("M3DMeshFaceCurvature[{0,0,0,1,0,0,0,1,0},{0,1,2},0]");
  await input.press("Control+Enter");
  const result = editor.getByLabel("Command result");
  await expect(result).toContainText("indexed-mesh-face-curvature/1");
  expect(JSON.parse((await result.textContent())!)).toMatchObject({ face: 0, vertices: [0, 1, 2],
    status: "withheld", curvature: null, qualification: { meanAbsoluteHUnit: "scene-unit⁻¹", meanKUnit: "scene-unit⁻²" } });
});
