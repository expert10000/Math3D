import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { saveLandscape, reopenLandscape } from "../e2e/helpers/rhLandscapeProject";
import { createRHProofExplorerReference } from "../../packages/core/src/rhProofExplorerReference";

test("RH experiments publish a reproducible notebook and navigate read-only dependencies", async ({page}, info) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-complex_analysis").click();
  await page.getByRole("button",{name:"RH Laboratory",exact:true}).click();
  const lab = page.getByRole("region",{name:"RH Laboratory workspace"});
  const click = (name:string) => lab.getByRole("button",{name,exact:true}).click();
  await click("Evidence");
  await expect(lab.getByRole("button",{name:"Evaluate selected ζ probe"})).toBeDisabled();
  await click("Draw integration path");
  const canvas = lab.getByRole("img", {name:/Complex domain grid/});
  for (const point of [{x:40,y:40},{x:120,y:40},{x:100,y:100}]) await canvas.click({position:point});
  await click("Close and save path");
  const inspector = lab.getByRole("region",{name:"RH Contour Inspector"});
  await expect(inspector.getByText(/1 paths · 3 segments/)).toBeVisible();
  await click("1/z on the square");
  await click("Estimate winding");
  await click("Estimate contour integral");
  await expect(inspector.getByText(/Predicted imaginary component from sampled winding 6\.283/)).toBeVisible();
  await click("1/z on square excluding the pole");
  await click("Estimate winding");
  const winding = inspector.getByText(/^Sampled turns:/);
  await expect(winding).toBeVisible();
  expect(Number((await winding.innerText()).match(/^Sampled turns: (.+?)\. Largest/)?.[1])).toBeCloseTo(0, 10);
  await click("Use circular polygon");
  await click("Estimate adaptive integral");
  await expect(inspector.getByText(/^Adaptive estimate · approximate/)).toBeVisible();
  await click("Experiments");
  await expect(lab.getByRole("figure",{name:"Hardy Z and Gram blocks"})).toBeVisible();
  await lab.getByRole("combobox",{name:"Experiment",exact:true}).selectOption("Explicit formula");
  const notebook = page.waitForEvent("download");
  await click("Export research notebook");
  const notebookPath = info.outputPath("explicit-formula.ipynb");
  await (await notebook).saveAs(notebookPath);
  const data = JSON.parse(await readFile(notebookPath, "utf8"));
  expect(data.nbformat).toBe(4);
  expect(data.cells[1].source.join("")).toContain("Truncated");
  const figure = page.waitForEvent("download");
  await click("Export vector figure");
  const figurePath = info.outputPath("explicit-formula.svg");
  await (await figure).saveAs(figurePath);
  expect(await readFile(figurePath, "utf8")).toContain("<title>Explicit formula</title>");
  await lab.getByRole("combobox",{name:"Experiment",exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath("rh-experiments.png")});
  await click("Research Library");
  const make = (chapterId:string) => createRHProofExplorerReference({
    repository:"example/rh-theory",revision:"a".repeat(40),volume:"I",chapterId,
    leanSource:{path:"Lean/Source.lean",sha256:"b".repeat(64)},
    chapterCertificate:{path:"receipts/Source.json",sha256:"c".repeat(64)},
  });
  const a = make("A01"), b = make("A02");
  await lab.getByLabel("Open theory snapshot").setInputFiles({
    name:"theory.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({
      format:"math3d.rh-theory-snapshot",version:2,entries:[
        {reference:b,prerequisites:[a.checksum],kind:"Proposition",title:"A02 node",annotation:"Example archived proposition."},
        {reference:a,prerequisites:[],kind:"Definition",title:"A01 node",annotation:"Example archived definition."},
      ],
    })),
  });
  const theory = lab.getByRole("region",{name:"RH Theory Study navigation"});
  await theory.getByText("Dependency diagram",{exact:true}).click();
  const graph = theory.getByRole("region",{name:"Theory dependency diagram"});
  await graph.getByRole("combobox",{name:"Dependency type"}).selectOption("Definition");
  await graph.getByRole("button",{name:"A01 node",exact:true}).press("Enter");
  await expect(theory.getByRole("combobox",{name:"Chapter or declaration"})).toHaveValue(a.checksum);
  await theory.getByRole("button",{name:"Bind declaration to experiment"}).click();
  await expect(lab.getByRole("region",{name:"Imported research chapters"})).toContainText("A01");
  await expect(theory.getByText("NOT_RUN",{exact:true})).toBeVisible();
  await theory.getByRole("combobox",{name:"Prepared experiment"}).selectOption("xi-pair");
  await theory.getByRole("button",{name:"Open experiment with source pin"}).click();
  await expect(lab.getByRole("heading",{name:"Functional equation and ξ"})).toBeVisible();
  await expect(lab.locator(".rhw-readout")).toContainText("2/5");
  await click("Research Library");
  await expect(theory.getByRole("link",{name:"Pinned Lean source"})).toHaveAttribute("href", /example\/rh-theory\/blob\//);
  await expect(theory.getByText("NOT_RUN",{exact:true})).toBeVisible();
});

test("RH archives arithmetic observations and replays and compares experiments offline", async ({page,context}, info) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-complex_analysis").click();
  await page.getByRole("button",{name:"RH Laboratory",exact:true}).click();
  const lab=page.getByRole("region",{name:"RH Laboratory workspace"});
  const click=(name:string)=>lab.getByRole("button",{name,exact:true}).click();
  await lab.getByLabel("Filter studies").fill("Hardy");
  await expect(lab.getByRole("button",{name:"Hardy Z and the critical line",exact:true})).toBeVisible();
  await expect(lab.getByRole("button",{name:"Real powers",exact:true})).toHaveCount(0);
  await lab.getByLabel("Filter studies").clear();
  await lab.getByLabel("Viewer layout").selectOption("4");
  await expect(lab.getByRole("figure",{name:"Critical-line profile linked to strip"})).toBeVisible();
  await click("Experiments");
  const kind=lab.getByRole("combobox",{name:"Experiment",exact:true});
  await kind.selectOption("Arithmetic functions");
  await lab.getByRole("combobox",{name:"Arithmetic family"}).selectOption("Möbius and Mertens");
  await expect(lab.getByRole("figure",{name:"Arithmetic functions"})).toContainText("M(x)");
  const download=page.waitForEvent("download");
  await click("Save experiment receipt");
  const path=info.outputPath("arithmetic-research.json");
  await (await download).saveAs(path);
  const archive=JSON.parse(await readFile(path,"utf8"));
  expect(archive.evidence).toBe("numerical");
  expect(archive.manifest.leanEvidence).toBe("NOT_RUN");
  await context.setOffline(true);
  await lab.getByLabel("Open experiment receipt as A").setInputFiles(path);
  await expect(lab.getByRole("figure",{name:"Experiment comparison B minus A"})).toBeVisible();
  await kind.selectOption("Explicit formula");
  await expect(lab.getByText(/require matching units/)).toBeVisible();
  await click("Replay experiment A parameters");
  await expect(kind).toHaveValue("Arithmetic functions");
  await expect(lab.getByRole("figure",{name:"Experiment comparison B minus A"})).toBeVisible();
  await page.setViewportSize({width:1920,height:1080});
  await kind.scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath("arithmetic-comparison.png")});
  const figure = page.waitForEvent("download");
  await click("Export vector figure");
  await (await figure).saveAs(info.outputPath("arithmetic.svg"));
  const notebook = page.waitForEvent("download");
  await click("Export research notebook");
  await (await notebook).saveAs(info.outputPath("arithmetic-research.ipynb"));
});

test("native landscape height survives Chromium page closure", async ({ page, context }, info) => {
  await context.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const id = await saveLandscape(page);
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto("/");
  await reopenLandscape(reopened, id);
  for (const [width, height] of [[1440,900], [1920,1080]]) {
    await reopened.setViewportSize({width,height});
    await reopened.screenshot({path:info.outputPath(`rh-landscape-${width}x${height}.png`)});
  }
});

async function openLab(page: Page) {
  await page.getByTestId("workspace-nav-graphs").click();
  await page.getByTestId("open-study-gallery").click();
  await page.getByTestId("launch-graph-complex-analysis").click();
  return page.getByTestId("module-study");
}

test("native research scenes link contour, Gram, symmetry and truncation probes", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  await page.getByTestId("workspace-nav-complex_analysis").click();
  await page.getByRole("button", { name: "RH Laboratory", exact: true }).click();
  const lab = page.getByRole("region", {name: "RH Laboratory workspace"});
  const button = (name: string) => lab.getByRole("button", {name, exact:true});
  await button("Parameters").click();
  const upload = lab.locator('input[type="file"]');
  const importJson = (data: unknown) => upload.setInputFiles({
    name: "experiment.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)),
  });
  await importJson({format:"math3d.rh-precision-grid", version:1, evidence:"numerical", provider:"mpmath 1.3.0",
    bounds:["0","1","0","1"], size:2, digits:24, cells:[
      {sigma:"0",t:"1",status:"ok",re:"0.00330022368532410287421711",im:"-0.418155449141321676689274"},
      {sigma:"1",t:"1",status:"ok",re:"0.582158059752003648199463",im:"-0.926848564330807076536424"},
      {sigma:"0",t:"0",status:"ok",re:"-0.5",im:"0.0"},{sigma:"1",t:"0",status:"pole"},
    ]});
  await expect(lab.getByText("Imported sampled mpmath grid.")).toBeVisible();
  for (const id of ["alpha","beta"]) {
    await importJson({format:"math3d.rh-candidates",version:1,source:id,rows:[{id,re:"1/2",im:"14.1"}]});
    await expect(lab.getByText(id === "alpha" ? "Imported candidates. Their residuals are approximate." :
      "Imported comparison catalogue. The first source remains the reference.")).toBeVisible();
  }
  await button("Evidence").click();
  await expect(lab.getByRole("heading",{name:"Catalogue comparison"})).toBeVisible();
  await button("0 + (0)i").click();
  await expect(lab.locator(".rhw-readout")).toContainText("σ 0");
  await button("Edit contour vertices").click();
  await lab.getByLabel("Contour source and ordered paths").fill(JSON.stringify({source:"z^2",loops:[[
    {re:-1,im:-1},{re:1,im:-1},{re:1,im:1},{re:-1,im:1},{re:-1,im:-1},
  ]]}));
  await button("Apply contour").click();
  await button("Estimate winding").click();
  await expect(lab.getByText(/^Sampled turns: 2\./)).toBeVisible();
  await button("Research Library").click();
  await button("Hardy Z across the first Gram interval").click();
  await expect(lab.getByLabel("Gram index")).toHaveValue("-1");
  await button("Next Gram interval").click();
  await expect(lab.getByLabel("Gram index")).toHaveValue("0");
  await button("Research Library").click();
  await button("Xi reflection at 2/5 + 3i").click();
  await button("Probe reflected point 1 − s").click();
  await expect(lab.locator(".rhw-readout")).toContainText("3/5");
  await expect(lab.getByRole("figure", {name:"Xi symmetry residual by offset"})).toBeVisible();
  await button("Research Library").click();
  await button("Prime-power jump at 8").click();
  await lab.getByLabel("Conjugate zero pairs").selectOption("2");
  await lab.getByText("Compare truncations at this x", {exact:true}).click();
  await expect(lab.getByRole("columnheader",{name:"Difference from sieve"})).toBeVisible();
});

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
  await page.getByLabel("RH n", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Select RH index", exact: true }).click();
  await page.getByRole("button", { name: "Return to the RH probe" }).click();
  await expect(lab.getByLabel("Selected n")).toHaveValue("12");
  await expect(lab.getByRole("button", { name: "Open discrete embedding in Curves" })).toBeEnabled();
  await lab.getByRole("button", { name: "Open discrete embedding in Curves" }).click();
  await page.getByLabel("RH n", { exact: true }).fill("11");
  await page.getByRole("button", { name: "Select RH index", exact: true }).click();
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
  const certified = lab.getByRole("table", { name: "Verified critical-line enclosures" });
  await expect(certified.getByRole("row")).toHaveCount(4);
  await expect(certified).toContainText("128 bits");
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
  const ref = process.env.RH_PROOF_REFERENCE
    ? JSON.parse(await readFile(process.env.RH_PROOF_REFERENCE, "utf8"))
    : createRHProofExplorerReference({ repository: "fixture/archive", revision: "a".repeat(40),
        volume: "II", chapterId: "F05", leanSource: { path: "Lean/F05.lean", sha256: "b".repeat(64) },
        chapterCertificate: { path: "F05.json", sha256: "c".repeat(64) } });
  await lab.locator('input[type="file"]').setInputFiles({ name: "reference.json",
    mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ref)) });
  await expect(lab.getByRole("link", { name: "Open pinned Lean source" })).toHaveAttribute("href",
    `https://github.com/${ref.repository}/blob/${ref.revision}/${ref.leanSource.path}`);
  await expect(lab.getByText("unverified", { exact: true })).toBeVisible();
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
  await expect(lab.getByRole("link", { name: "Open pinned chapter certificate" })).toHaveAttribute("href",
    `https://github.com/${ref.repository}/blob/${ref.revision}/${ref.chapterCertificate.path}`);
  await expect(lab.getByText("NOT_RUN", { exact: true })).toBeVisible();
});

test("RH-S01 and RH-S08 open native surfaces and carry exact samples through Field Explorer", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByLabel("Family exponents b").fill("1/2, 7/3");
  await expect(lab.getByRole("figure", { name: "Real exponent family" })).toContainText("b = 7/3");
  await lab.getByRole("button", { name: "3D surface", exact: true }).click();
  const surface = lab.locator('canvas[aria-label^="Real power surface"]');
  await expect(surface).toBeVisible();
  await surface.click();
  const base = lab.getByLabel("Base a", { exact: true });
  await expect(base).not.toHaveValue("2");
  expect(Number.isInteger((Number(await base.inputValue()) - .125) / ((4 - .125) / 32))).toBe(true);
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S02");
  await lab.getByRole("button", { name: "3D surface", exact: true }).click();
  await expect(lab.locator('canvas[aria-label^="Complex exponent surface"]')).toBeVisible();
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S08");
  await lab.getByRole("button", { name: "Open in Field Explorer" }).click();
  const field = page.getByTestId("module-workspace").getByRole("region", { name: "RH sampled Field Explorer" });
  await expect(field).toBeVisible();
  await field.getByRole("combobox", { name: "Field component" }).selectOption("modulus");
  const grid = field.getByRole("img", { name: /Complex domain grid/ });
  await grid.focus();
  await grid.press("ArrowRight");
  await expect(field.locator("dd").filter({ hasText: /^0\.5625$/ })).toBeVisible();
  await field.getByRole("combobox", { name: "Slice direction" }).selectOption("vertical");
  await expect(field.getByRole("figure", { name: "Selected field column" })).toBeVisible();
  await field.getByRole("button", { name: "3D surface", exact: true }).click();
  await expect(field.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
  await page.screenshot({ path: info.outputPath("rh-native-field.png") });
  await field.getByRole("region", { name: "Native complex height surface" }).screenshot({
    path: info.outputPath("rh-native-surface.png"),
  });
  await field.getByRole("button", { name: "Return to RH field probe" }).click();
  await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("0.5625");
  await expect(lab.getByRole("combobox", { name: "Field", exact: true })).toHaveValue("modulus");
  await expect(lab.getByRole("combobox", { name: "Slice direction" })).toHaveValue("vertical");
  await expect(lab.getByRole("button", { name: "3D surface", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("RH-S08 opens the native contour workspace with the study expression", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S08");
  await lab.getByRole("button", { name: "Open native contour tools" }).click();
  await expect(lab).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Complex function expression" })).toHaveValue("z^2");
  await page.getByRole("button", { name: "Inspect contour in RH Laboratory" }).click();
  const inspector = lab.getByRole("region", { name: "RH Contour Inspector" });
  await expect(inspector.getByText(/^z\^2 · 1 paths ·/)).toBeVisible();
  await inspector.getByRole("button", { name: "Estimate contour integral" }).click();
  await expect(inspector.getByRole("status")).toContainText("Closed contour · approximate");
  await expect(inspector.getByRole("row", { name: /Region below the first enclosure/ })).toBeVisible();
});

test("RH-S09 restores the critical-strip surface, zoom and exact probe from a Project", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S09");
  await lab.getByLabel("σ", { exact: true }).fill("1/2");
  await lab.getByLabel("t", { exact: true }).fill("141/10");
  await lab.getByRole("button", { name: "Zoom to probe" }).click();
  await lab.getByRole("combobox", { name: "Field", exact: true }).selectOption("log-modulus");
  await lab.getByRole("combobox", { name: "Slice direction" }).selectOption("vertical");
  await lab.getByRole("button", { name: "3D surface", exact: true }).click();
  await expect(lab.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
  await lab.getByTestId("study-full-workspace").click();
  await lab.getByRole("button", { name: "Save Project", exact: true }).click();
  await expect(lab.getByText("Saved in Projects · RH Laboratory · Critical strip", { exact: true })).toBeVisible();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries
    .find((entry: { title: string }) => entry.title === "RH Laboratory · Critical strip").id);
  await page.reload();
  await page.getByTestId("projects-toggle").click();
  await page.getByTestId(`project-open-saved-${id}`).click();
  await expect(lab.getByLabel("t", { exact: true })).toHaveValue("141/10");
  await expect(lab.getByLabel("Region center Im", { exact: true })).toHaveValue("14.1");
  await expect(lab.getByLabel("Region width", { exact: true })).toHaveValue("2");
  await expect(lab.getByRole("combobox", { name: "Field", exact: true })).toHaveValue("log-modulus");
  await expect(lab.getByRole("combobox", { name: "Slice direction" })).toHaveValue("vertical");
  await expect(lab.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
});

test("RH prepared native scene saves an orbited camera with its exact probe", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Prepared scene" }).selectOption("power-sheets");
  await expect(lab.getByRole("combobox", { name: "Workspace mode" })).toHaveValue("native");
  const canvas = lab.locator('canvas[aria-label^="Complex exponent surface"]');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2 + 35, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.rh-lab.v1.RH-S02")!).surfaceCamera))
    .toMatchObject({ eye: expect.any(Array), target: expect.any(Array) });
  const pose = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.rh-lab.v1.RH-S02")!).surfaceCamera);
  await lab.getByRole("button", { name: "Save Project", exact: true }).click();
  await expect(lab.getByText(/^Saved in Projects · RH Laboratory/)).toBeVisible();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries[0].id);
  await page.reload();
  await page.getByTestId("projects-toggle").click();
  await page.getByTestId(`project-open-saved-${id}`).click();
  await expect(canvas).toBeVisible();
  await expect(lab.getByLabel("Exponent real part", { exact: true })).toHaveValue("1/2");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("math3d.rh-lab.v1.RH-S02")!).surfaceCamera))
    .toEqual(pose);
});

test("RH-S20 and RH-S27 keep independent point and candidate selections approximate", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Study", exact: true }).selectOption("RH-S09");
  await lab.getByRole("combobox", { name: "Workspace mode" }).selectOption("full");
  const input = lab.locator('input[type="file"]');
  await input.setInputFiles({
    name: "reference.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
      format: "math3d.rh-precision-probe", version: 1, provider: "mpmath 1.3.0", digits: 24,
      sigma: "1/2", t: "141/10", re: "0.00469840018348913540491890", im: "-0.0270582823742507728819805",
    })),
  });
  const evidence = lab.getByRole("region", { name: "RH independent point evidence" });
  await evidence.getByRole("button", { name: "Select reference coordinate" }).click();
  await expect(lab.getByLabel("t", { exact: true })).toHaveValue("141/10");
  await input.setInputFiles({
    name: "candidates.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({
      format: "math3d.rh-candidates", version: 1, source: "Test ordinate list",
      rows: [{ id: "first", re: "1/2", im: "14.13472514173469379" }],
    })),
  });
  await evidence.getByRole("button", { name: "first", exact: true }).click();
  await expect(lab.getByLabel("t", { exact: true })).toHaveValue("14.13472514173469379");
  await expect(evidence.getByText("Numerical |ζ(s)|", { exact: true })).toBeVisible();
});

test("RH-S18 restores the Dirichlet source station to the native family surface", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.goto("/");
  const lab = await openLab(page);
  await lab.getByRole("combobox", { name: "Prepared scene" }).selectOption("compensated-sums");
  const surface = lab.locator('canvas[aria-label^="Dirichlet family surface"]');
  await expect(surface).toBeVisible();
  await lab.getByRole("button", { name: "Open exact rows in Graph" }).click();
  await page.getByLabel("RH n", { exact: true }).fill("15");
  await page.getByRole("button", { name: "Select RH index", exact: true }).click();
  await page.getByRole("button", { name: "Return to the RH probe" }).click();
  await expect(surface).toBeVisible();
  await expect(lab.getByLabel("Selected n")).toHaveValue("15");
  await expect(lab.getByLabel("σ", { exact: true })).toHaveValue("1/2");
});

test("Complex Analysis owns the native RH research workspace", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("math3d.computeEngines.firstLaunchSeen", "1"));
  await page.setViewportSize({ width:1920,height:1080 });
  await page.goto("/");
  await page.getByTestId("workspace-nav-complex_analysis").click();
  await page.getByRole("button",{name:"RH Laboratory",exact:true}).click();
  const rh = page.getByRole("region",{name:"RH Laboratory workspace"});
  await expect(rh.locator('canvas[aria-label^="Complex height surface"]')).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await page.screenshot({path:"test-results/rh-workspace-1920x1080.png"});
  await page.setViewportSize({width:1440,height:900});
  await rh.getByLabel("Viewer layout").selectOption("4");
  await expect(rh.locator(".rhw-views > article")).toHaveCount(4);
  const divider = rh.getByRole("separator", { name: "Resize left panel" });
  await divider.press("ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "222");
  await rh.locator("header").scrollIntoViewIfNeeded();
  const fourth = await rh.locator(".rhw-views > article").nth(3).boundingBox();
  expect(fourth!.y + fourth!.height).toBeLessThanOrEqual(900);
  await page.screenshot({path:"test-results/rh-workspace-1440x900.png"});
  await rh.getByRole("button",{name:"Theory",exact:true}).click();
  await expect(rh.locator(".katex")).toBeVisible();
  await rh.getByRole("button",{name:"Explore this example"}).click();
  await expect(rh.getByRole("heading",{name:"Hardy Z and the critical line"})).toBeVisible();
  await rh.getByRole("button",{name:"Research Library",exact:true}).click();
  await expect(rh.getByText("Proof Explorer handoff",{exact:true})).toBeVisible();
  if (process.env.RH_PROOF_REFERENCE) {
    await rh.getByLabel("Open authorized chapter reference").setInputFiles(process.env.RH_PROOF_REFERENCE);
    await expect(rh.getByRole("region", {name:"Imported research chapters"})).toBeVisible();
    await expect(rh.getByRole("link", {name:"Open pinned Lean source"})).toBeVisible();
    await expect(rh.getByText("NOT_RUN", {exact:true})).toBeVisible();
  }
  await rh.getByRole("button",{name:"Save Project",exact:true}).click();
  await expect(rh.getByText(/^Saved in Projects · RH Laboratory/)).toBeVisible();
  const projectId = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries[0].id);
  await page.reload();
  await page.getByTestId("projects-toggle").click();
  await page.getByTestId(`project-open-saved-${projectId}`).click();
  await expect(rh.getByLabel("Viewer layout")).toHaveValue("4");
  await expect(rh.getByRole("heading",{name:"Hardy Z and the critical line"})).toBeVisible();
  for (const mode of ["guided","full","native"]) {
    await rh.getByRole("button",{name:mode,exact:true}).click();
    await expect(rh.getByRole("button",{name:mode,exact:true})).toHaveAttribute("aria-pressed","true");
  }
  await rh.getByRole("button",{name:"Critical Strip",exact:true}).first().click();
  await rh.getByRole("button",{name:"Open in Field Explorer"}).click();
  await page.getByRole("button",{name:"Return to RH field probe"}).click();
  await expect(rh.getByLabel("Viewer layout")).toHaveValue("4");
});
