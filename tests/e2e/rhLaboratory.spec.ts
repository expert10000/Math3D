import { expect, test } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { saveLandscape, reopenLandscape } from "./helpers/rhLandscapeProject";
import { launchRepoElectron } from "./helpers/electronLauncher";
import { resizeSurfaceAppWindow } from "./helpers/surfaceAppHarness";

test("native RH runs and cancels local providers and reopens decimal evidence", async ({}, info) => {
  test.skip(process.env.MATH3D_RH_LIVE_TEST !== "1", "Requires local mpmath 1.3.0 and pinned Python-FLINT");
  const profile = info.outputPath("rh-live-provider");
  const launch = () => launchRepoElectron({args:["."], env:{
    ...process.env, APPDATA:profile, LOCALAPPDATA:profile, MATH3D_E2E_PROFILE_ROOT:profile,
  }});
  const first = await launch();
  let project: string;
  try {
    const page = await first.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
    await page.reload();
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("button",{name:"RH Laboratory",exact:true}).click();
    const lab = page.getByRole("region",{name:"RH Laboratory workspace"});
    await lab.getByRole("button",{name:"Evidence",exact:true}).click();
    await lab.getByLabel("Decimal digits").selectOption("80");
    await lab.getByRole("button",{name:"Evaluate selected ζ probe"}).click();
    await expect(lab.getByText("Computed an approximate decimal ζ point.")).toBeVisible();
    await expect(lab.getByText("mpmath 1.3.0 · 80 output digits")).toBeVisible();
    await lab.getByLabel("Samples per axis").selectOption("17");
    await lab.getByRole("button",{name:"Evaluate decimal grid"}).click();
    await lab.getByRole("button",{name:"Cancel local computation"}).click();
    await expect(lab.getByText("Cancelled by user.")).toBeVisible();
    await lab.getByLabel("Samples per axis").selectOption("3");
    await lab.getByRole("button",{name:"Evaluate decimal grid"}).click();
    await expect(lab.getByText("Computed an approximate decimal ζ grid.")).toBeVisible();
    await lab.getByLabel("Decimal digits").selectOption("120");
    await lab.getByRole("button",{name:"Evaluate comparison grid B"}).click();
    await expect(lab.getByText("Computed comparison decimal grid B.")).toBeVisible();
    await lab.getByLabel("Decimal digits").selectOption("80");
    await lab.getByLabel("Maximum isolation steps").selectOption("2");
    await lab.getByRole("button",{name:"Verify ζ rectangle"}).click();
    await expect(lab.getByText(/Fresh Arb result · 1 zeros with multiplicity/)).toBeVisible();
    await lab.getByText("Arb receipt",{exact:true}).click();
    await expect(lab.locator("pre").filter({hasText:"lastVerified"})).toContainText("14.1345");
    await lab.getByRole("button",{name:"Research Library",exact:true}).click();
    await lab.getByRole("button",{name:"Save Project",exact:true}).click();
    await expect(lab.getByText(/^Saved in Projects · RH Laboratory/)).toBeVisible();
    project = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries[0].id);
  } finally { await first.close(); }
  const second = await launch();
  try {
    const page = await second.firstWindow();
    await resizeSurfaceAppWindow({app:second,page,profileDir:profile}, 1440, 900);
    await page.getByTestId("projects-toggle").click();
    await page.getByTestId(`project-open-saved-${project}`).click();
    const lab = page.getByRole("region",{name:"RH Laboratory workspace"});
    await lab.getByRole("button",{name:"Evidence",exact:true}).click();
    await expect(lab.getByLabel("Decimal digits")).toHaveValue("80");
    await expect(lab.getByText("Imported mpmath grid · 3 × 3 · 80 digits")).toBeVisible();
    await lab.getByRole("button",{name:"Precision grid",exact:true}).click();
    const projection = lab.getByRole("region",{name:"Decimal grid visualization"});
    await expect(projection.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
    const decimalDomain = projection.getByRole("article").filter({
      has: page.getByRole("heading",{name:"Decimal grid domain",exact:true}),
    });
    await decimalDomain.getByRole("img",{name:/Complex domain grid/}).click();
    await expect(projection.getByText(/^σ = 1\/2, t = 28269\/2000 · ζ ≈/)).toBeVisible();
    await projection.getByRole("checkbox",{name:"Show native vs decimal discrepancy"}).check();
    await expect(projection.getByText(/^Observed \|Δf\|/)).toBeVisible();
    await expect(projection.getByText(/B · mpmath 1.3.0 · 120 digits/)).toBeVisible();
    await expect(projection.getByRole("table",{name:/Decimal differences B − A/})).toBeVisible();
    await page.screenshot({path:info.outputPath("precision-grid.png")});
    await resizeSurfaceAppWindow({app:second,page,profileDir:profile}, 1920, 1080);
    await projection.getByText(/^σ = 1\/2, t = 28269\/2000 · ζ ≈/).scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath("precision-grid-wide.png")});
    await projection.getByRole("checkbox",{name:"Show B − A discrepancy map"}).check();
    await projection.getByRole("heading",{name:"Grid A",exact:true}).scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath("precision-comparison.png")});
  } finally { await second.close(); }
});

test("native landscape height survives Electron cold reopen", async ({}, info) => {
  const profile = info.outputPath("landscape-profile");
  const launch = () => launchRepoElectron({ args: ["."], env: {
    ...process.env, APPDATA: profile, LOCALAPPDATA: profile, MATH3D_E2E_PROFILE_ROOT: profile,
  } });
  const first = await launch();
  let id: string;
  try {
    const page = await first.firstWindow();
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
    await page.reload();
    id = await saveLandscape(page);
  } finally { await first.close(); }
  const second = await launch();
  try { await reopenLandscape(await second.firstWindow(), id); } finally { await second.close(); }
});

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
    const surface = { app, page, profileDir: profile };
    await resizeSurfaceAppWindow(surface, 1920, 1080);
    await page.waitForLoadState("domcontentloaded");
    await page.evaluate(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
    await page.reload();
    await page.getByTestId("workspace-nav-complex_analysis").click();
    await page.getByRole("button", { name: "RH Laboratory", exact: true }).click();
    const workspace = page.getByTestId("module-workspace").getByRole("region", { name: "RH Laboratory workspace" });
    await expect(workspace.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
    await page.screenshot({ path: info.outputPath("combined-1920x1080.png") });
    await resizeSurfaceAppWindow(surface, 1440, 900);
    const frames = page.evaluate(() => new Promise<number[]>(resolve => {
      const intervals: number[] = [];
      let previous: number | undefined;
      function record(t: number) {
        if (previous !== undefined) intervals.push(t - previous);
        previous = t;
        if (intervals.length === 90) resolve(intervals);
        else requestAnimationFrame(record);
      }
      requestAnimationFrame(record);
    }));
    await workspace.getByLabel("Viewer layout").selectOption("4");
    await expect(workspace.locator(".rhw-views > article")).toHaveCount(4);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    const intervals = await frames;
    const sorted = [...intervals].sort((a, b) => a - b);
    const frameLog = info.outputPath("split-to-quad-frame-times.json");
    await writeFile(frameLog, JSON.stringify({ intervals, unit: "ms", p50: sorted[44], p95: sorted[85], maximum: sorted[89] }));
    await info.attach("split-to-quad-frame-times", { path: frameLog, contentType: "application/json" });
    await page.screenshot({ path: info.outputPath("combined-1440x900.png") });
    await workspace.getByRole("button", { name: "Open in Field Explorer" }).click();
    const field = page.getByTestId("module-workspace").getByRole("region", { name: "RH sampled Field Explorer" });
    await expect(field).toBeVisible();
    await field.getByRole("button", { name: "Return to RH field probe" }).click();
    await expect(workspace.getByLabel("Viewer layout")).toHaveValue("4");
  } finally { await app.close(); }
});
