import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { browserScientificBundle } from "../fixtures/graph-field/browserScientificBundle";
import { expectProjectOpened } from "../helpers/projectOpen";

const { zipSync } = createRequire(resolve("renderer/package.json"))("fflate");

test("browser Field Explorer switches native layouts and retains keyboard panel choices", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const panel = page.getByTestId("project-explorer-panel");
  await page.getByTestId("projects-toggle").click();
  const header = panel.getByTestId("project-explorer-header");
  if (!await header.getByText("More", { exact: true }).isVisible()) {
    const details = header.getByTestId("project-detail-toggle");
    if (!await details.isVisible()) await header.getByTestId("project-gallery-layout-toggle").click();
    if (!await header.getByText("More", { exact: true }).isVisible()) await details.click();
  }
  await header.getByText("More", { exact: true }).click();
  await header.getByRole("button", { name: "Import / export" }).click();
  await panel.getByTestId("scientific-import-zip").setInputFiles({ name: "flow.sscene.zip",
    mimeType: "application/zip", buffer: Buffer.from(zipSync(Object.fromEntries(
      browserScientificBundle().map(file => [file.path, file.bytes])))) });
  await panel.getByTestId("project-import-open").click();
  await expectProjectOpened(panel);
  if (await panel.isVisible()) await page.getByTestId("projects-toggle").click();
  await page.getByTestId("workspace-nav-graphs").click();
  const explorer = page.getByTestId("scientific-field-explorer");
  await expect(explorer).toBeVisible();
  const tools = explorer.getByRole("group", { name: "Field workspace tools" });
  await tools.getByLabel("Sources width").press("ArrowRight");
  await expect(tools.getByLabel("Sources width")).toHaveValue("305");
  await tools.getByRole("button", { name: "− Inspector" }).press("Enter");
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await tools.getByRole("button", { name: "Split views" }).click();
  await expect(explorer).toHaveAttribute("data-layout", "split");
  await tools.getByRole("button", { name: "Quad views" }).click();
  await expect(explorer.locator(".vector-field3d-linked-cell")).toHaveCount(4);
  await tools.getByRole("button", { name: "Link slice cameras" }).click();
  await expect(tools.getByRole("button", { name: "Link slice cameras" })).toHaveAttribute("aria-pressed", "true");
  await tools.getByRole("button", { name: "+ Inspector" }).click();
  await explorer.getByRole("button", { name: "Preview all views", exact: true }).first().click();
  await explorer.getByRole("button", { name: "Zoom xy in" }).click();
  await explorer.getByRole("button", { name: "Pan xz right" }).click();
  const maps = explorer.locator(".vector-field3d-linked-cell .vector-field3d-slice > svg");
  await expect(maps).toHaveCount(3);
  const boxes = await maps.evaluateAll(nodes => nodes.map(n => n.getAttribute("viewBox")));
  expect(new Set(boxes).size).toBe(1);
  expect(boxes[0]).not.toBe("0 0 640 560");
  await tools.getByRole("button", { name: "− Inspector" }).click();
  await tools.getByRole("button", { name: "Single view" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.field-explorer.panels.v1")!)))
    .toMatchObject({ sources: 305, hideInspector: true });
  await expect(explorer.locator("#fex-inspector")).toBeHidden();
  await page.setViewportSize({ width: 740, height: 800 });
  await tools.getByRole("button", { name: "Reset panels" }).click();
  await expect(explorer.locator("#fex-inspector")).toBeVisible();
  await expect(explorer.locator(".scientific-field-explorer-viewer")).toBeVisible();
});
