import { test, expect, type Page } from "@playwright/test";
import { proceduralEditor } from "../helpers/constructionContinuity";
const tools = (p: Page) => p.getByRole("dialog", { name: "Project tools" });
const open = async (p: Page) => {
  await p.getByRole("button", { name: "Project tools", exact: true }).click();
  await expect(tools(p)).toBeVisible();
};
const close = async (p: Page) => tools(p).getByRole("button", { name: "Close", exact: true }).click();
async function run(p: Page, source: string) {
  const e = await proceduralEditor(p);
  await e.fill(source);
  await e.press("Control+Enter");
  await expect(p.getByTestId("geometry-script-execution-status")).toHaveText("Run applied");
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
});
test("A held local module and stepped plot stay independent of the command session", async ({ page }) => {
  await page.getByTestId("open-command-bar").click();
  const b = page.getByRole("dialog", { name: "Math3D command bar" });
  const e = b.getByRole("textbox", { name: "Command bar" });
  const submit = async (s: string) => {
    await e.fill(s);
    await e.press("Control+Enter");
  };
  await submit("a=7");
  await submit(
    'DynamicModule[{a=2},Panel[Column[{Slider[Dynamic[a],{1,5,1}],Button["Next",a=a+1],Dynamic[a^2]}]]]',
  );
  const panel = b.getByRole("region", { name: "Interactive controls" });
  await expect(panel.locator("output")).toHaveText("4");
  await panel.getByRole("button", { name: "Next" }).press("Enter");
  await expect(panel.locator("output")).toHaveText("9");
  await expect(b.getByRole("region", { name: "Session definitions" })).toContainText("a = 7");
  await panel.getByRole("button", { name: "Keep as project tool" }).click();
  await submit("Manipulate[Plot[a*x,{x,0,1}],{{a,2},1,5,1}]");
  const graph = b.getByRole("region", { name: "Graph preview" });
  await graph.getByLabel("Manipulate parameter").press("ArrowRight");
  await graph.getByLabel("Curve probe").press("End");
  await expect(graph.locator("output")).toContainText("Point (1, 3)");
  await e.press("Escape");
  await open(page);
  await expect(tools(page).locator("output")).toHaveText("9");
});
test("A bound drag cancels or commits once and cold restore retains the pinned controller", async ({
  page,
}) => {
  await run(page, "clear\nadd box as linked width=9");
  await open(page);
  const d = tools(page);
  const button = (name: string) => d.getByRole("button", { name, exact: true });
  await button("Add derivative slider").click();
  await button("Bind live").click();
  const slider = d.getByLabel("Control a", { exact: true });
  await expect(d).toContainText("effective width 9");
  async function drag(cancel: boolean) {
    await slider.scrollIntoViewIfNeeded();
    const box = (await slider.boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.25, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.52, y, { steps: 14 });
    await expect(d).toContainText("Preview 24");
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
  }
  await drag(true);
  await expect(slider).toHaveValue("2");
  await expect(d).toContainText("Committed 9");
  await drag(false);
  await expect(d).toContainText("Committed 24");
  await button("Undo scene edit").click();
  await expect(slider).toHaveValue("2");
  await expect(d).toContainText("Committed 9");
  await button("Redo scene edit").click();
  await expect(slider).toHaveValue("3");
  await expect(d).toContainText("Committed 24");
  await slider.press("Home");
  await expect(d.getByRole("alert")).toContainText("scene units");
  await expect(slider).toHaveValue("3");
  await button("Pin to toolbar").click();
  await close(page);
  const bar = page.getByRole("dialog", { name: "Math3D command bar" });
  async function project() {
    await page.getByTestId("open-command-bar").click();
    await bar.getByText("Local command project", { exact: true }).click();
  }
  await project();
  await bar.getByRole("button", { name: "Save command project" }).click();
  await expect(bar).toContainText("Command project saved.");
  await page.reload();
  await project();
  await bar.getByRole("button", { name: "Review saved project" }).click();
  await expect(bar).toContainText("1 panels");
  await bar.getByRole("button", { name: "Restore saved project" }).click();
  await page.getByRole("button", { name: "Open Panel 1", exact: true }).click();
  await expect(slider).toHaveValue("3");
  await expect(d).toContainText("Committed 24");
  await slider.press("ArrowLeft");
  await expect(d).toContainText("Committed 9");
});
test("Recorded updates and measurements resolve stable IDs after a layout change", async ({ page }) => {
  await run(page, "clear\nadd box as tracked width=2");
  await open(page);
  const d = tools(page);
  await d.getByRole("button", { name: "Start recording" }).click();
  await run(page, "set tracked width=4\nselect tracked");
  await open(page);
  await d.getByRole("button", { name: "Record width measurement" }).click();
  await d.getByRole("button", { name: "Save recorded tool" }).click();
  await close(page);
  await run(page, "set tracked width=2");
  await page.setViewportSize({ width: 1150, height: 800 });
  await open(page);
  await d.getByRole("button", { name: "Preview replay" }).click();
  await expect(d).toContainText("tracked · effective width 4");
  await d.getByRole("button", { name: "Apply replay" }).click();
  await close(page);
  await expect(page.getByLabel("Current geometry scene script", { exact: true })).toHaveValue(
    /as tracked width=4\s/,
  );
});
test.describe("Touch controls", () => {
  test.use({ hasTouch: true });
  test("Touch slider uses the same local update as keyboard input", async ({ page }) => {
    await open(page);
    const d = tools(page);
    await d.getByRole("button", { name: "Add derivative slider" }).tap();
    const slider = d.getByLabel("Control a", { exact: true });
    await slider.tap();
    await expect(slider).toHaveValue("3");
    await expect(d.locator("output")).toHaveText("24");
    await slider.press("ArrowLeft");
    await expect(d.locator("output")).toHaveText("9");
  });
});
test("Two private panels retain independent values and keyboard actions at narrow width", async ({
  page,
}) => {
  await open(page);
  const d = tools(page);
  const add = d.getByRole("button", { name: "Add local panel" });
  await add.click();
  await add.click();
  await page.setViewportSize({ width: 390, height: 844 });
  const first = d.getByRole("article", { name: "Panel 1", exact: true });
  const second = d.getByRole("article", { name: "Panel 2", exact: true });
  await first.getByRole("slider").press("ArrowRight");
  await expect(first.locator("output").first()).toHaveText("9");
  await expect(second.locator("output").first()).toHaveText("4");
  await first.getByRole("checkbox").press("Space");
  await expect(first.locator("output").last()).toHaveText("false");
  await expect(second.locator("output").last()).toHaveText("true");
  const field = second.getByRole("spinbutton");
  await field.fill("5");
  await field.press("Enter");
  await expect(second.locator("output").first()).toHaveText("25");
  await first.getByRole("button", { name: "Reset a", exact: true }).press("Space");
  await expect(first.locator("output").first()).toHaveText("4");
  expect(await d.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await close(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await expect(second.locator("output").first()).toHaveText("25");
});
test("A second writer and a script override cannot change a bound box until detach", async ({ page }) => {
  await run(page, "clear\nadd box as linked width=9");
  await open(page);
  const d = tools(page);
  await d.getByRole("button", { name: "Add derivative slider" }).click();
  await d.getByRole("button", { name: "Bind live" }).click();
  await d.getByRole("button", { name: "Add derivative slider" }).click();
  await d.getByRole("button", { name: "Bind live" }).click();
  await expect(d.getByRole("alert")).toContainText("Competing writers");
  await close(page);
  const editor = await proceduralEditor(page);
  await editor.fill("set linked width=5");
  await editor.press("Control+Enter");
  const scene = page.getByLabel("Current geometry scene script", { exact: true });
  await expect(scene).toHaveValue(/as linked width=9\s/);
  await expect(page.getByText(/Bound linked.*detach in Project tools/i).first()).toBeVisible();
  await open(page);
  await d.getByRole("button", { name: "Detach", exact: true }).click();
  await close(page);
  await editor.press("Control+Enter");
  await expect(scene).toHaveValue(/as linked width=5\s/);
});
