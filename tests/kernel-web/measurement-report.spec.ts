import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import type { ScientificSelection } from "@math3d/core";
import { exerciseDependencyRefresh } from "../e2e/helpers/projectContinuation";

const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));

test("V4 worker refreshes an affected Project as one reversible transaction", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await exerciseDependencyRefresh(page, "affected");
});

test("V4 verifies an authored distance and publishes a source-linked Workbook", async ({ page }) => {
  const project = core.instantiateMath3DProjectTemplate("derivative-study", "v4-measurement-report");
  const graph = project.workspace.entries.find(entry => entry.module === "graph2d")!.checkpoint;
  const source = core.viewerSourceFromDocument(graph);
  let prepared = project;
  for (const [index, position] of [[0, 0], [3, 4]].entries()) {
    const selection: ScientificSelection = {
      format: "math3d.scientific-selection", schemaVersion: 1,
      identity: { kind: "authored", id: core.createStableDocumentId("scientific-selection", [source.documentId, index]) },
      role: "probe",
      source: { kind: "document", documentId: source.documentId,
        checkpoint: { revision: source.revision, structuralHash: source.structuralHash } },
      frame: { kind: "cartesian", axes: [{ name: "x", unit: "m" }, { name: "y", unit: "m" }] },
      geometry: { kind: "point", position },
    };
    prepared = core.upsertProjectScientificSelection(prepared, selection);
  }
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("projects-toggle").click();
  const panel = page.getByTestId("project-explorer-panel");
  await panel.getByTestId("project-import-file").setInputFiles({
    name: "measurement-project.json", mimeType: "application/json",
    buffer: Buffer.from(core.serializeMath3DProject(prepared)),
  });
  await panel.getByTestId("project-import-open").click();
  const inspector = panel.getByTestId("project-cursor-inspector");
  await expect(panel).toBeVisible();
  if (!await inspector.isVisible()) {
    if (await panel.getByTestId("project-gallery-layout-toggle").isVisible())
      await panel.getByTestId("project-gallery-layout-toggle").click();
    if (!await inspector.isVisible())
      await panel.getByRole("button", { name: "View current project", exact: true }).click();
  }
  await inspector.getByText("Point measurements", { exact: true }).click();
  const anchors = inspector.getByRole("group", { name: "Ordered measurement points" });
  await anchors.getByRole("checkbox", { name: "0, 0" }).check();
  await anchors.getByRole("checkbox", { name: "3, 4" }).check();
  await inspector.getByLabel("Measurement name").fill("Three-four-five diagonal");
  await inspector.getByRole("button", { name: "Record measurement" }).click();
  await expect(inspector.getByText("· 5 m", { exact: true })).toBeVisible();
  await inspector.getByRole("button", { name: "Recompute from source" }).click();
  await expect(inspector.getByRole("status")).toContainText("The current source reproduces this measurement.");
  await inspector.getByRole("button", { name: "Create Workbook report" }).click();
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("math3d.project.v1") ?? "null");
    const result = saved?.workspace.results.find((item: { provenance: { operation: { type: string } } }) =>
      item.provenance.operation.type === "project.point-measurement");
    const workbook = saved?.workbooks.find((item: { title: string }) => item.title === "Measurement · Three-four-five diagonal");
    return { value: result?.summary.value, unit: result?.summary.unit, workbook: !!workbook };
  })).toEqual({ value: 5, unit: "m", workbook: true });
});
