import { test, expect, type Page } from "@playwright/test";
import { clickGeometryControl } from "../helpers/geometryControl";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
});
async function openScene(page: Page) {
  await page.getByTestId("workspace-nav-geometry").click();
  await expect(page.getByTestId("geometry-primary-navigation")).toBeVisible();
  await clickGeometryControl(page, "geometry-mode-procedural");
  await clickGeometryControl(page, "geometry-open-script-workspace");
  const area = page.getByTestId("geometry-procedural-script-editor");
  await expect(area).toBeVisible();
  return area;
}
const preview = (page: Page) => page.getByRole("dialog", { name: "Translation preview" });
test("Scene migration highlights every loss and preserves independent edits through twenty focus changes", async ({
  page,
}) => {
  const area = await openScene(page);
  const original = "add box as first width=4\nadd sphere as ball\nset first rx=1 sy=2";
  await area.fill(original);
  await area.press("End");
  await area.press("Space");
  const saved = await area.inputValue();
  const cursor = await area.evaluate((e: HTMLTextAreaElement) => e.selectionStart);
  await page.getByRole("button", { name: "Preview translation" }).click();
  const dialog = preview(page),
    left = dialog.getByLabel("Scene Script copy"),
    right = dialog.getByLabel("Command copy");
  await expect(dialog.getByRole("button", { name: "Export strict commands" })).toBeDisabled();
  await expect(dialog).toContainText("Property omitted · rx");
  await expect(dialog).toContainText("Property omitted · sy");
  await dialog.getByRole("button", { name: "Line 2" }).click();
  await expect
    .poll(() => left.evaluate((e: HTMLTextAreaElement) => e.value.slice(e.selectionStart, e.selectionEnd)))
    .toBe("add sphere as ball");
  await left.press("Control+End");
  await left.press("Enter");
  const draft = await right.inputValue();
  await right.press("Control+End");
  await right.press("Space");
  for (let i = 0; i < 20; i++) await (i % 2 ? right : left).focus();
  await expect(left).toHaveValue(saved + "\n");
  await expect(right).toHaveValue(draft + " ");
  await expect(dialog).toContainText("Property omitted · sy");
  await right.press("Control+z");
  await expect(right).toHaveValue(draft);
  await left.press("Control+z");
  await expect(left).toHaveValue(saved);
  await dialog.getByRole("button", { name: "Cancel translation" }).click();
  await expect(area).toHaveValue(saved);
  expect(await area.evaluate((e: HTMLTextAreaElement) => e.selectionStart)).toBe(cursor);
  await area.press("Control+z");
  await expect(area).toHaveValue(original);
});
test("Scene migration exports only an equivalent preview and stages removals without applying them", async ({
  page,
}) => {
  const area = await openScene(page);
  const original = "clear\nadd box as sample width=4\nhide sample\nshow sample\nselect sample";
  await area.fill(original);
  await page.getByRole("button", { name: "Preview translation" }).click();
  const dialog = preview(page);
  await expect(dialog.getByRole("status")).toContainText("Exact mapping available");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export strict commands" }).click();
  expect((await download).suggestedFilename()).toBe("translated.m3dlang");
  await dialog.getByRole("button", { name: "Review in command bar" }).click();
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  await bar.getByRole("button", { name: "Run native command" }).click();
  await expect(bar.getByRole("region", { name: "Geometry changes" })).toContainText("M3DSceneClear[]");
  await bar.getByRole("button", { name: "Discard preview" }).click();
  await expect(bar).toContainText("Command history · 0");
  await bar.getByRole("button", { name: "Close", exact: true }).click();
  await expect(area).toHaveValue(original);
});
test("Journey migration keeps output labels and checks evidence without running the original builder", async ({
  page,
}) => {
  await page.getByTestId("workspace-nav-architecture").click();
  await page
    .getByTestId("architecture-workspace-panel")
    .getByRole("button", { name: "Journey builder" })
    .click();
  const builder = page.getByRole("region", { name: "Scientific journey" });
  const text = builder.getByLabel("Steps or journey JSON");
  const original = await text.inputValue();
  await builder.getByRole("button", { name: "Preview translation" }).click();
  const dialog = preview(page);
  await expect(dialog).toContainText("Rational roots require the typed plan");
  await expect(dialog.getByRole("button", { name: "Export strict commands" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Check native plan" }).click();
  await expect(dialog.getByRole("status")).toContainText("proof · proven");
  await dialog.getByRole("button", { name: "Cancel translation" }).click();
  await expect(text).toHaveValue(original);
  await expect(builder.getByText("Job and provenance")).toHaveCount(0);
  await builder.getByRole("button", { name: "Run journey" }).click();
  await expect(builder.getByText("Journey complete", { exact: true })).toBeVisible();
});

test("Migration checks expose native bounds and Journey values pending external comparison", async ({
  page,
}) => {
  await page.getByTestId("workspace-nav-architecture").click();
  const panel = page.getByTestId("architecture-workspace-panel");
  await panel.getByRole("button", { name: "Symbolic checks", exact: true }).click();
  const checks = panel.getByRole("region", { name: "Symbolic reference checks" });
  for (const [name, count, field] of [
    ["D-44", "54", "minimum"],
    ["D-45", "23", "coefficients"],
    ["D-46", "36", "midpoints"],
    ["D-47", "90", "volumes"],
  ]) {
    await checks.getByRole("button", { name: new RegExp(name) }).click();
    await expect(checks).toContainText(count + " real values");
    await expect(checks.getByRole("table", { name: "Reference groups" })).toContainText(field);
    await expect(checks).toContainText("Native only");
  }
});

test("Typed removal reports the original IDs and undo restores them together", async ({ page }) => {
  const open = page.getByTestId("open-command-bar");
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  const draft = bar.getByRole("textbox", { name: "Command bar" });
  await open.click();
  await draft.fill('M3DSceneAdd["leftBox",M3DBox[{1,2,3}]];M3DSceneAdd["rightBox",M3DBox[{0,0,0}]]');
  await draft.press("Control+Enter");
  await draft.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await open.click();
  await draft.fill('M3DSceneDelete["leftBox"];M3DSceneDelete["rightBox"]');
  await draft.press("Control+Enter");
  await expect(bar.getByRole("region", { name: "Geometry changes" })).toContainText(
    "Remove · leftBox, rightBox",
  );
  await draft.press("Control+Shift+Enter");
  await expect(bar).toHaveCount(0);
  await open.click();
  await bar.getByRole("button", { name: "Undo command program" }).click();
  await draft.fill('M3DSelect["leftBox"];M3DSelect["rightBox"]');
  await draft.press("Control+Enter");
  await expect(bar.getByRole("region", { name: "Geometry changes" })).toContainText("Selection · rightBox");
});
