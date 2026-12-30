import { expect, test } from "@playwright/test";
import { launchRepoElectron } from "./helpers/electronLauncher";

test("RH Laboratory saves a native Project and restores exact inputs after an Electron restart", async ({}, info) => {
  const profile = info.outputPath("rh-electron-profile");
  const launch = () => launchRepoElectron({ args: ["."], env: {
    ...process.env, APPDATA: profile, LOCALAPPDATA: profile, MATH3D_E2E_PROFILE_ROOT: profile,
  } });
  let projectId: string;
  const first = await launch();
  try {
    const page = await first.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
    await page.reload();
    await page.getByTestId("workspace-nav-graphs").click();
    await page.getByTestId("open-study-gallery").click();
    await page.getByTestId("launch-graph-complex-analysis").click();
    const lab = page.getByTestId("module-study");
    await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S04");
    await lab.getByLabel("σ", { exact: true }).fill("1/2");
    await lab.getByLabel("Selected n").fill("11");
    await lab.getByLabel("Compare σ family").check();
    await lab.getByLabel("Family real parts σ").fill("1/2, 7/4");
    await expect(lab.getByRole("figure", { name: "Dirichlet family" })).toContainText("σ = 7/4");
    await lab.getByTestId("study-full-workspace").click();
    await expect(lab.getByText("M3DDirichletPartialSum[11,{1/2,0}]", { exact: true })).toBeVisible();
    await lab.getByRole("button", { name: "Save Project", exact: true }).click();
    await expect(lab.getByText("Saved in Projects · RH Laboratory · Dirichlet partial sums", { exact: true })).toBeVisible();
    projectId = await page.evaluate(() => {
      const library = JSON.parse(localStorage.getItem("math3d.project-library.v1")!);
      return library.entries.find((entry: { title: string }) => entry.title === "RH Laboratory · Dirichlet partial sums").id;
    });
  } finally { await first.close(); }
  const reopened = await launch();
  try {
    const page = await reopened.firstWindow();
    await page.getByTestId("projects-toggle").click();
    await page.getByTestId(`project-open-saved-${projectId}`).click();
    const lab = page.getByTestId("module-study");
    await expect(lab.getByLabel("Selected n")).toHaveValue("11");
    await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("1/2");
    await expect(lab.getByLabel("Family real parts σ")).toHaveValue("1/2, 7/4");
    await expect(lab.getByRole("figure", { name: "Dirichlet family" })).toContainText("σ = 7/4");
    await expect(lab.getByText("M3DDirichletPartialSum[11,{1/2,0}]", { exact: true })).toBeVisible();
    await lab.getByRole("combobox", { name: "Workspace mode" }).selectOption("native");
    await expect(lab.locator('canvas[aria-label^="Dirichlet family surface"]')).toBeVisible();
    await expect(lab.getByLabel("Selected n")).toHaveValue("11");
    await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("1/2");
    await page.screenshot({ path: info.outputPath("rh-electron-reopen.png") });
  } finally { await reopened.close(); }
});

test("Complex Analysis opens the RH Laboratory in the Electron main viewer", async ({}, info) => {
  const profile = info.outputPath("rh-native-electron");
  const app = await launchRepoElectron({ args: ["."], env: {
    ...process.env, APPDATA: profile, LOCALAPPDATA: profile, MATH3D_E2E_PROFILE_ROOT: profile,
  } });
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
    await page.reload();
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("button", { name: "RH Laboratory", exact: true }).click();
    const workspace = page.getByTestId("module-workspace").getByRole("region", { name: "RH Laboratory workspace" });
    await expect(workspace.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
    await workspace.getByLabel("Viewer layout").selectOption("4");
    await expect(workspace.locator(".rhw-views > article")).toHaveCount(4);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  } finally { await app.close(); }
});
