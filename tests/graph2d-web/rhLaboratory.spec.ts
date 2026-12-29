import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function openLab(page: Page) {
  await page.getByTestId("workspace-nav-graphs").click();
  await page.getByTestId("open-study-gallery").click();
  await page.getByTestId("launch-graph-complex-analysis").click();
  return page.getByTestId("module-study");
}

test("RH-B01 links exact probes through Guided, Full, cold reopen and report replay", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  let lab = await openLab(page);
  await expect(lab.getByText("baseDerivative", { exact: true })).toBeVisible();
  await expect(lab.getByText("12", { exact: true })).toBeVisible();
  await lab.getByLabel("Base a", { exact: true }).fill("4");
  await lab.getByRole("button", { name: "1/2", exact: true }).click();
  await lab.getByTestId("study-full-workspace").click();
  await expect(lab.getByText("M3DRealPower[4,1/2]", { exact: true })).toBeVisible();
  await lab.getByRole("button", { name: "Open as a complex power" }).click();
  await expect(lab.getByText("M3DComplexPower[{4,0},{1/2,0},0]", { exact: true })).toBeVisible();
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S04");
  if ((await lab.getByTestId("study-full-workspace").textContent()) === "Full workspace")
    await lab.getByTestId("study-full-workspace").click();
  await lab.getByLabel("σ", { exact: true }).fill("1/2");
  await lab.getByLabel("Selected n").fill("11");
  await expect(lab.getByRole("button", { name: "11", exact: true })).toHaveAttribute("aria-pressed", "true");
  await lab.getByLabel("First displayed n").fill("12");
  await expect(lab.getByText("The selected sample is outside the available results.")).toBeVisible();
  await lab.getByLabel("First displayed n").fill("10");
  await expect(lab.getByText("M3DDirichletPartialSum[11,{1/2,0}]", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 740 });
  await lab.getByTestId("study-full-workspace").focus();
  await expect(lab.getByTestId("study-full-workspace")).toBeFocused();
  await expect.poll(() => lab.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("rh-laboratory-compact.png") });
  const [download] = await Promise.all([
    page.waitForEvent("download"), lab.getByRole("button", { name: "Export study report" }).click(),
  ]);
  const file = (await download.path())!;
  const report = JSON.parse(await readFile(file, "utf8"));
  expect(report.result.probe.key).toBe(11);
  expect(report.result.predecessor.key).toBe(10);
  expect(report.state.sigma).toBe("1/2");
  await page.reload();
  await page.setViewportSize({ width: 1440, height: 850 });
  lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S04");
  await expect(lab.getByLabel("Selected n")).toHaveValue("11");
  await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("1/2");
  await lab.getByLabel("Selected n").fill("13");
  await lab.locator('input[type="file"]').setInputFiles(file);
  await expect(lab.getByText("M3DDirichletPartialSum[11,{1/2,0}]", { exact: true })).toBeVisible();
});
