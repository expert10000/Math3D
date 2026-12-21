import { clickGeometryControl } from "../helpers/geometryControl";
import { test, expect } from "@playwright/test";
import {
  exerciseContinuity,
  proceduralEditor,
  compareTranslatedRender,
} from "../helpers/constructionContinuity";
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
});
test("Bilingual Geometry retains one box across both undo and redo steps", async ({ page }) => {
  await exerciseContinuity(page);
  const panel = page.getByRole("dialog", { name: "Construction exports" });
  await page.getByRole("button", { name: "Construction exports" }).click();
  for (const kind of ["snapshot", "recorded history"]) {
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Export " + kind }).click();
    const file = await (await download).path();
    await panel.getByLabel("Check exported file in isolation").setInputFiles(file!);
    await expect(panel.getByRole("status")).toContainText(
      kind === "snapshot"
        ? "Verified snapshot · 1 objects · 0 recorded edits"
        : "Verified history · 1 objects · 3 recorded edits",
    );
  }
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await clickGeometryControl(page, "geometry-professional-panel-object");
  const width = page.getByTestId("geometry-object-param-width");
  await expect(width).toHaveValue("6");
  await width.fill("8");
  await width.press("Tab");
  await proceduralEditor(page);
  const scene = page.getByLabel("Current geometry scene script", { exact: true });
  await expect(scene).toHaveValue(/add box as linked width=8\s/);
  await page.getByRole("button", { name: "Construction exports" }).click();
  await expect(panel.getByRole("list", { name: "Applied construction edits" })).toContainText(
    "set linked width=8",
  );
  await expect(panel.getByRole("button", { name: "Export recorded history" })).toBeEnabled();
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Undo scene edit", exact: true }).click();
  await expect(scene).toHaveValue(/add box as linked width=6\s/);
  await expect(scene).toHaveValue(/select linked$/);
});
test("Restoring both unfinished drafts merges a box by ID without running either source", async ({
  page,
}) => {
  const editor = await proceduralEditor(page);
  await editor.fill("clear\nadd box as stable width=4");
  await editor.press("Control+Enter");
  await expect(page.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
  await editor.fill("clear\nadd sphere as unwanted");
  const open = page.getByTestId("open-command-bar"),
    bar = page.getByRole("dialog", { name: "Math3D command bar" });
  await open.click();
  const draft = bar.getByRole("textbox", { name: "Command bar" });
  await draft.fill("M3DSceneClear[]");
  await bar.getByText("Local command project", { exact: true }).click();
  await bar.getByRole("button", { name: "Save command project" }).click();
  await expect(bar).toContainText("Command project saved.");
  await page.reload();
  const area = await proceduralEditor(page);
  const keep = page.getByRole("button", { name: "Keep current draft" });
  if (await keep.isVisible()) await keep.click();
  await area.fill("clear\nadd box as stable width=2");
  await area.press("Control+Enter");
  await expect(page.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
  await open.click();
  await bar.getByText("Local command project", { exact: true }).click();
  await bar.getByRole("button", { name: "Review saved project" }).click();
  await expect(bar.getByRole("region", { name: "Saved command project" })).toContainText("stable · width 4");
  await bar.getByRole("button", { name: "Restore saved project" }).click();
  await expect(bar).toHaveCount(0);
  await proceduralEditor(page);
  await expect(area).toHaveValue("clear\nadd sphere as unwanted");
  const current = page.getByLabel("Current geometry scene script", { exact: true });
  await expect(current).toHaveValue(/add box as stable width=4/);
  expect((await current.inputValue()).match(/add /g)).toHaveLength(1);
  await open.click();
  await expect(draft).toHaveValue("M3DSceneClear[]");
  await expect(bar).toContainText("Command history · 0");
});

test("Scene Script and translated commands agree on object state and rendered area", async ({ page }) => {
  await compareTranslatedRender(page);
});
test.describe("Touch controls", () => {
  test.use({ hasTouch: true });
  test("Scene Script only preserves anonymous IDs and capture without the command UI", async ({ page }) => {
    const editor = await proceduralEditor(page);
    const toggle = page.getByRole("button", { name: "Scene Script only", exact: true });
    await toggle.tap();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("open-command-bar")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Preview translation" })).toHaveCount(0);
    await editor.fill("clear\nadd box width=4");
    await editor.press("Control+Enter");
    await expect(page.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
    const current = page.getByLabel("Current geometry scene script", { exact: true });
    const source = await current.inputValue();
    expect(source).toMatch(/add box as obj_\d+ width=4/);
    await page.getByTestId("geometry-scene-to-script").click();
    await page.getByTestId("geometry-script-to-scene").click();
    await expect(current).toHaveValue(source);
    await toggle.tap();
    await expect(page.getByTestId("open-command-bar")).toBeVisible();
  });
});
