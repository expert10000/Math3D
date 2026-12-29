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
  await lab.getByRole("button", { name: "Open exact rows in Graph" }).click();
  await page.getByRole("button", { name: "Return to the RH probe" }).click();
  await expect(lab.getByLabel("Selected n")).toHaveValue("11");
  await expect(lab.getByRole("button", { name: "Open discrete embedding in Curves" })).toBeEnabled();
  await lab.getByRole("button", { name: "Open discrete embedding in Curves" }).click();
  await page.getByRole("button", { name: "Return to the RH probe" }).click();
  await expect(lab.getByLabel("Selected n")).toHaveValue("11");
  await lab.getByRole("button", { name: "Open in Notebook" }).click();
  const command = page.getByRole("region", { name: "RH Laboratory command editor" });
  await expect(command.getByRole("textbox", { name: "RH Laboratory command", exact: true })).toHaveValue("M3DDirichletPartialSum[11,{1/2,0}]");
  await command.getByRole("button", { name: "Run native command" }).click();
  await expect(command.getByLabel("Command result")).toHaveText(report.result.probe.sample.value.re + " + 0i");
  await page.getByRole("button", { name: "Return to RH Laboratory", exact: true }).click();
  await expect(lab.getByLabel("Selected n")).toHaveValue("11");
});

test("RH-S08 and RH-S11 share field probes, cancellation and candidate data", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  const study = lab.getByRole("combobox", { name: "Study", exact: true });
  await study.selectOption("RH-S08");
  await lab.getByTestId("study-full-workspace").click();
  await expect(lab.getByRole("img", { name: /Complex domain grid/ })).toBeVisible();
  await lab.getByLabel("σ", { exact: true }).fill("1");
  await lab.getByLabel("t", { exact: true }).fill("1");
  await expect(lab.getByText("Slice imaginary coordinate", { exact: true })).toBeVisible();
  await lab.getByRole("button", { name: "1/z", exact: true }).click();
  await expect(lab.getByText("33 × 33 · 1 masked")).toBeVisible();
  await lab.getByRole("button", { name: "Pin grid for comparison" }).click();
  await expect(lab.getByText(/1088 compatible values · maximum modulus difference 0/)).toBeVisible();
  await lab.getByRole("combobox", { name: "Grid resolution" }).selectOption("65");
  await expect(lab.getByText("Comparison requires the same coordinates and resolution.")).toBeVisible();
  await page.screenshot({ path: info.outputPath("rh-complex-domain.png") });
  await study.selectOption("RH-S09");
  await lab.getByRole("combobox", { name: "Grid resolution" }).selectOption("129");
  await lab.getByRole("button", { name: "Cancel calculation" }).click();
  await expect(lab.getByText("Calculation cancelled.")).toBeVisible();
  await study.selectOption("RH-S11");
  await lab.getByTestId("study-full-workspace").click();
  const candidates = lab.getByRole("table", { name: "Numerical root candidates" });
  await expect(candidates.getByRole("row")).toHaveCount(4);
  const first = candidates.getByRole("button").first();
  const root = (await first.textContent())!;
  await first.click();
  await expect(lab.getByLabel("t", { exact: true })).toHaveValue(root);
  await expect(candidates.getByRole("button").first()).toHaveAttribute("aria-pressed", "true");
});

test("RH-S16 exports a native Project and restores a local theorem reference after reload", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/?rhPreset=dirichlet-series");
  let lab = page.getByTestId("module-study");
  await expect(lab.getByRole("heading", { name: /Convergence and truncation/ })).toBeVisible();
  await lab.getByLabel("σ", { exact: true }).fill("7/4");
  await lab.getByLabel("Last computed n").fill("321");
  await lab.getByLabel("Selected n").fill("19");
  await lab.getByTestId("study-full-workspace").click();
  await lab.getByText("Proof Explorer handoff", { exact: true }).click();
  await expect(lab.getByText("fixture:ordinary-series", { exact: true })).toBeVisible();
  await expect(lab.getByText("NOT_RUN", { exact: true })).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"), lab.getByRole("button", { name: "Export Project", exact: true }).click(),
  ]);
  const raw = await readFile((await download.path())!);
  const id = JSON.parse(raw.toString()).project.identity.id;
  await page.goto("/");
  await page.getByTestId("projects-toggle").click();
  const projects = page.getByTestId("project-explorer-panel");
  await projects.getByTestId("project-import-file").setInputFiles({ name: "rh-project.json", mimeType: "application/json", buffer: raw });
  await projects.getByTestId("project-import-open").click();
  await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("7/4");
  await expect(lab.getByLabel("Selected n")).toHaveValue("19");
  await expect(lab.getByLabel("Last computed n")).toHaveValue("321");
  await lab.getByRole("button", { name: "Close study" }).click();
  await page.reload();
  await page.getByTestId("projects-toggle").click();
  await projects.getByTestId(`project-open-saved-${id}`).click();
  lab = page.getByTestId("module-study");
  await expect(lab.getByLabel("Selected n")).toHaveValue("19");
  await lab.getByText("Proof Explorer handoff", { exact: true }).click();
  await expect(lab.getByText("fixture:ordinary-series", { exact: true })).toBeVisible();
});
