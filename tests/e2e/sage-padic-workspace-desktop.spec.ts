import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

const core = require(resolve("packages/core/src/index.ts"));
const zp = require(resolve("renderer/src/features/sageLab/examples/sage-padic-zp-sage95.json"));
const qp = require(resolve("tests/fixtures/sage-padic-qp-sage95.json"));
const refinedZp = { ...zp, precision: 7,
  entries: Object.fromEntries(Object.entries(zp.entries).map(([key, value]) => {
    const entry = value as (typeof zp.entries)["a"];
    return [key, { ...entry, text: entry.text.replace("7^6", "7^7"), absolutePrecision: 7,
      relativePrecision: entry.relativePrecision + 1, digits: [...entry.digits, 0] }];
  })),
  hensel: { ...zp.hensel, rootResidue: "155830", modulus: "823543", absolutePrecision: 7, relativePrecision: 7,
    text: "3 + 7 + 2*7^2 + 6*7^3 + 7^4 + 2*7^5 + 7^6 + O(7^7)" } };

test("Number Theory scans all Hensel seeds offline and preserves saved studies", async () => {
  test.setTimeout(240_000);
  let runs = 0;
  const server = createServer((request, response) => {
    if (request.method === "POST" && request.url === "/run") runs += 1;
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", available: false, operations: [] }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Sage mock did not bind.");
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const workspace = core.createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
      artifacts: [], relations: [], committedSelection: null, constructions: [] });
    let project = core.createMath3DProject(workspace,
      { stableKey: "hensel-seed-scan", title: "Hensel seed scan" });
    const zz = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "ZZ"),
      label: "ZZ", revision: 1, definition: { kind: "integer-ring" } });
    project = core.upsertMath3DProjectAlgebraObject(project, zz);
    const target = { objectId: zz.id, revision: 1 };
    const request = core.buildAlgebraOperationRequest(project, target, "sage.numberTheory.padic", "docker",
      { prime: 7, precision: 6, a: zp.entries.a.source, b: zp.entries.b.source,
        hensel: { coefficients: ["-2", "0", "1"], seed: 3 } });
    const evidence = core.createProjectAlgebraEvidence(project.identity.id, project.algebraObjects, request,
      { ...zp, target, targetHash: zz.contentHash }, { engine: "sagemath", version: "9.5", backend: "docker",
        jobId: "hensel-scan-existing", elapsedMs: 1, warnings: [] });
    project = core.addMath3DProjectAlgebraEvidence(project, evidence);
    const open = async (raw: string) => {
      ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
      await resetSurfaceAppState(ctx.page);
      const { id } = project.identity;
      await ctx.page.evaluate(({ id, title, raw }) => {
        localStorage.setItem("math3d.project.v1", raw);
        localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
        localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
          entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
      }, { id, title: project.metadata.title, raw });
      await ctx.page.reload();
      await ctx.page.getByTestId("workspace-nav-number_theory").click();
      return ctx.page.getByTestId("number-theory-workspace");
    };
    const activeProject = await open(core.serializeMath3DProject(project));
    await expect(activeProject.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
    const padic = activeProject.getByTestId("number-theory-padic-workspace");
    await padic.getByText("Optional Hensel lift", { exact: true }).click();
    const prime = padic.getByLabel("Prime p");
    const precision = padic.getByLabel("Precision digits N");
    const coefficients = padic.getByLabel("Polynomial coefficients, constant first");
    const scan = padic.getByRole("button", { name: "Scan roots" });
    const table = padic.getByRole("table", { name: "Hensel seed scan results" });
    await prime.fill("3");
    await precision.fill("3");
    await coefficients.fill("0, 0, -1, 1");
    await scan.click();
    const singular = table.getByRole("row").filter({ has: padic.getByRole("button", { name: "Use seed 0" }) });
    const simple = table.getByRole("row").filter({ has: padic.getByRole("button", { name: "Use seed 1" }) });
    await expect(singular.getByRole("cell").nth(0)).toHaveText(/= 27$/);
    await expect(singular.getByRole("cell").nth(1)).toHaveText("0, 9, 18");
    await expect(singular).toContainText("Singular candidates");
    await expect(simple.getByRole("cell").nth(1)).toHaveText("1");
    await expect(simple).toContainText("Unique p-adic lift");
    await simple.getByRole("button", { name: "Use seed 1" }).click();
    await expect(padic.getByLabel("Root seed modulo p")).toHaveValue("1");
    await expect(padic.getByRole("button", { name: "Run and save p-adic study" })).toBeDisabled();
    await prime.fill("31");
    await expect(table).toHaveCount(0);
    await precision.fill("6");
    await coefficients.fill("0, 0, 1");
    await scan.click();
    await expect(table.getByRole("cell").first()).toHaveText(/= 29791$/);
    await expect(table).toContainText("Capped at last complete level");
    await expect(padic.getByText("For each capped seed, the next level exceeded 64 residues.")).toBeVisible();
    expect(runs).toBe(0);

    const persisted = await activeProject.page().evaluate((id: string) =>
      localStorage.getItem(`math3d.project.v1.payload.${id}`), project.identity.id);
    if (!persisted) throw new Error("The existing Project was not retained.");
    expect(core.parseMath3DProject(persisted).algebraEvidence).toEqual(project.algebraEvidence);
    await closeSurfaceApp(ctx); ctx = null;
    const reopened = await open(persisted);
    const studies = reopened.getByRole("region", { name: "Saved studies" });
    await studies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 6 digits · Hensel lift" }).click();
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("38181");
    expect(runs).toBe(0);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => server.close(() => done())); }
});

test("Number Theory recovers Sage, saves a first p-adic study, and reopens Zp/Qp evidence", async () => {
  test.setTimeout(300_000);
  let online = false;
  let capabilities = ["sage.numberTheory.gcd", "sage.numberTheory.modInverse"];
  let failRun = true;
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/health") { res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5",
      available: online, status: online ? "ok" : "test connection diagnostic",
      operations: online ? capabilities : [] })); return; }
    let body = "";
    req.on("data", (chunk) => { body += String(chunk); });
    req.on("end", () => {
      const request = JSON.parse(body);
      if (failRun) {
        res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", operation: request.operation,
          success: false, latex: "", warnings: [], error: "Example run failed", result: {} }));
        return;
      }
      const fixture = request.params.domain === "Qp" ? qp : request.params.precision === 7 ? refinedZp : zp;
      const entries = request.params.a.numerator === "4" && request.params.b.numerator === "3"
        ? { ...fixture.entries, a: fixture.entries.b, b: fixture.entries.a } : fixture.entries;
      res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", operation: request.operation,
        success: true, latex: "", warnings: [], result: { ...fixture,
          entries: { ...entries, sum: { ...entries.sum, text: "999 + O(7^100)" } },
          hensel: fixture.hensel ? { ...fixture.hensel, text: "999 + O(7^100)" } : null,
          target: request.params.target, targetHash: request.params.targetHash } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Sage mock did not bind.");
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const surface = core.createSurfaceDocument({ stableKey: "sage-g02-surface", metadata: { title: "Project Surface" }, source: {
      representation: "parametric", domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false },
        v: { min: -1, max: 1, periodic: false } }, units: { length: "unitless" }, orientation: {},
      parameters: {}, branchPolicy: null,
      definition: { familyId: "sage-g02-plane", expressions: { x: "u", y: "v", z: "0" } },
    } });
    const workspace = core.createMixedWorkspaceDocument({ entries: [{ module: "surface", checkpoint: surface,
      expected: surface.identity, replay: null }], activeDocumentIds: [surface.identity.id], results: [],
      artifacts: [], relations: [], committedSelection: null, constructions: [] });
    const project = core.createMath3DProject(workspace, { stableKey: "sage-g02-desktop", title: "p-adic studies · run-ab12" });
    const install = async (raw: string) => {
      await ctx!.page.evaluate(({ id, title, raw }) => {
        localStorage.setItem("math3d.project.v1", raw);
        localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
        localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
          entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
      }, { id: project.identity.id, title: project.metadata.title, raw });
      await ctx!.page.reload();
      await ctx!.page.getByTestId("projects-toggle").click();
      await ctx!.page.getByTestId(`project-open-saved-${project.identity.id}`).click();
      await ctx!.page.getByTestId("workspace-nav-number_theory").click();
    };
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
    await resetSurfaceAppState(ctx.page);
    await install(core.serializeMath3DProject(project));
    const numberTheory = ctx.page.getByTestId("number-theory-workspace");
    const runtimeStatus = numberTheory.getByTestId("number-theory-runtime-status");
    const padic = numberTheory.getByTestId("number-theory-padic-workspace");
    const studies = numberTheory.getByRole("region", { name: "Saved studies" });
    await expect(numberTheory.getByRole("button", { name: "Switch project" })).toBeVisible();
    await expect(numberTheory.getByText("p-adic studies", { exact: true })).toBeVisible();
    await expect(runtimeStatus).toHaveText("Sage worker unavailable");
    await expect(padic.getByRole("button", { name: "Run and save p-adic study" })).toBeDisabled();
    await numberTheory.getByText("Diagnostics", { exact: true }).click();
    await expect(numberTheory.getByText("test connection diagnostic")).toBeVisible();
    await numberTheory.getByRole("button", { name: "Runtime setup" }).click();
    await expect(numberTheory.getByTestId("number_theory-runtime-view")).toBeVisible();
    await expect(numberTheory.getByRole("button", { name: "Check Sage worker" })).toBeVisible();
    await padic.getByRole("button", { name: "Create a number field" }).click();
    await expect(numberTheory.getByTestId("cas-new-structure-form").getByLabel("Type")).toHaveValue("number-field");
    await expect(numberTheory.getByRole("button", { name: "Create ℚ base" })).toBeEnabled();
    await numberTheory.getByRole("button", { name: "p-adic study", exact: true }).click();
    const exampleSelector = padic.getByLabel("Example");
    const exampleResult = padic.getByTestId("padic-saved-result");
    const loadExample = async (id: string) => {
      await exampleSelector.selectOption(id);
      await padic.getByRole("button", { name: "Try an example" }).click();
    };
    await loadExample("unit-cancellation");
    await expect(padic.getByLabel("Operand a", { exact: true })).toHaveValue("1");
    await expect(padic.getByLabel("Operand b", { exact: true })).toHaveValue("-1");
    await expect(exampleResult.getByRole("table", { name: "b digits by power of 7" }).locator("tbody td"))
      .toHaveText(["6", "6", "6", "6", "6", "6", "?"]);
    await loadExample("exact-zero");
    await expect(exampleResult).toContainText("All coefficients are exactly zero.");
    const exactZeroCells = exampleResult.getByRole("row").filter({ has: ctx.page.getByRole("button", { name: "a", exact: true }) });
    await expect(exactZeroCells.getByRole("cell", { name: "∞", exact: true })).toHaveCount(2);
    await loadExample("negative-powers");
    await expect(exampleResult.getByRole("table", { name: "Product digits by power of 5" }).getByRole("columnheader").nth(1))
      .toHaveText("5-3");
    await loadExample("carry-at-cutoff");
    await expect(exampleResult.getByRole("table", { name: "Sum digits by power of 7" }).locator("tbody td"))
      .toHaveText(["0", "?"]);
    await exampleSelector.selectOption("hensel");
    await padic.getByRole("button", { name: "Try an example" }).click();
    await expect(padic.getByTestId("padic-saved-result")).toContainText("precomputed with SageMath 9.5");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("38181");
    await padic.getByRole("button", { name: "Product", exact: true }).click();
    await expect(padic.getByRole("button", { name: "Product", exact: true })).toHaveAttribute("aria-pressed", "true");
    const productDigits = padic.getByRole("table", { name: "Product digits by power of 7" });
    await expect(productDigits.getByRole("columnheader").last()).toHaveText("76");
    await expect(productDigits.locator('td[data-digit-state="unknown"]')).toHaveText("?");
    await expect(studies).toContainText("Run a study to save it here.");
    online = true;
    await numberTheory.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(runtimeStatus).toContainText("study operations unavailable");
    await expect(numberTheory.getByTestId("number-theory-runtime-recovery")).toContainText("Rebuild and restart");
    await expect(padic.getByRole("button", { name: "Run and save p-adic study" })).toBeDisabled();
    capabilities = ["sage.numberTheory.padic"];
    await numberTheory.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(runtimeStatus).toContainText("ready");
    await expect(padic).toContainText("Saving a study also creates its ℤ parent.");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Example run failed");
    await expect(numberTheory.getByText("No structures in this Project yet.")).toBeVisible();
    failRun = false;
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("precision lost");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("Hensel root");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("7 + O(7^6)");
    await expect(padic.getByTestId("padic-saved-result")).not.toContainText("999");
    await expect(studies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 6 digits · Hensel lift" })).toBeVisible();
    const inspector = numberTheory.getByRole("region", { name: "Number Theory Inspector" });
    await expect(inspector.getByText("SageMath 9.5 · Sage worker")).toBeVisible();
    await expect(inspector.getByText("6 absolute · 5 relative")).toBeVisible();
    await inspector.getByText("Execution details", { exact: true }).click();
    await expect(inspector.getByText("Run ID", { exact: true })).toBeVisible();
    const edit = padic.getByRole("button", { name: "Edit as new study" });
    const refine = padic.getByRole("button", { name: "Rerun at higher precision" });
    const operandA = padic.getByLabel("Operand a", { exact: true });
    const operandB = padic.getByLabel("Operand b", { exact: true });
    await expect(operandA).toHaveCount(0);
    await edit.click();
    await operandA.fill("99");
    await expect(refine).toHaveCount(0);
    await expect(padic.getByTestId("padic-saved-result").getByRole("row", { name: /^a 3 / })).toBeVisible();
    await padic.getByRole("button", { name: "Discard changes" }).click();
    await padic.getByRole("button", { name: "Rerun at higher precision" }).click();
    await expect(padic.getByTestId("padic-saved-result")).toContainText("requested precision 7 digits");
    await expect(productDigits.getByRole("row", { name: /^6 digits/ }).locator('td[data-digit-state="unknown"]').first()).toHaveText("?");
    await expect(productDigits.getByRole("row", { name: /^7 digits/ }).locator('td[data-digit-state="new"]')).toHaveText("0");
    await expect(productDigits.getByRole("row", { name: /^7 digits/ }).locator('td[data-digit-state="unknown"]')).toHaveText("?");
    await expect(productDigits.getByRole("row", { name: /^7 digits/ }).locator('td[data-digit-state="stable"]'))
      .toHaveText(["5", "1", "0", "0", "0", "0"]);
    await padic.getByRole("button", { name: "Sum", exact: true }).click();
    const sumDigits = padic.getByRole("table", { name: "Sum digits by power of 7" });
    await expect(sumDigits.getByRole("row", { name: /^6 digits/ }).getByRole("cell").nth(0)).toHaveText("6");
    await expect(sumDigits.getByRole("row", { name: /^6 digits/ }).getByRole("cell").nth(1)).toHaveText("5");
    await expect(sumDigits.getByRole("row", { name: /^7 digits/ }).getByRole("cell").nth(1)).toHaveText("6");
    await padic.getByRole("button", { name: "Hensel root", exact: true }).click();
    await expect(padic.getByRole("table", { name: "Hensel root digits by power of 7" })
      .locator('td[data-digit-state="new"]')).toHaveText("1");
    await edit.click();
    await expect(operandA).toHaveValue("3");
    await expect(padic.getByLabel("Precision digits N")).toHaveValue("7");
    await expect(padic.getByLabel("Polynomial coefficients, constant first")).toHaveValue("-2, 0, 1");
    await expect(padic.getByLabel("Root seed modulo p")).toBeVisible();
    const saveEdit = padic.getByRole("button", { name: "Run and save as new study" });
    await padic.getByLabel("Prime p").fill("9");
    await saveEdit.click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("p ≤ 31");
    await expect(padic.getByLabel("Prime p")).toHaveValue("9");
    await padic.getByLabel("Prime p").fill("7");
    await operandA.fill("4");
    await operandB.fill("3");
    await saveEdit.click();
    await expect(studies.getByRole("button", { name: "ℤ at p=7 · 4 + 3 · 7 digits · Hensel lift" })).toBeVisible();
    await expect(studies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 7 digits · Hensel lift" })).toBeVisible();
    await expect(padic.getByText(/^Comparing /)).toHaveCount(0);
    await expect(operandA).toHaveCount(0);
    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await expect(operandA).toHaveValue("3");
    await padic.getByLabel("Domain").selectOption("Qp");
    await padic.getByLabel("Prime p").fill("5");
    await padic.getByLabel("Precision digits N").fill("8");
    await padic.getByLabel("Operand a", { exact: true }).fill("1/5");
    await padic.getByLabel("Operand b", { exact: true }).fill("-1/5");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("undetermined");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("5^-1 + O(5^7)");
    await padic.getByRole("button", { name: "a", exact: true }).click();
    const operandDigits = padic.getByRole("table", { name: "a digits by power of 5" });
    await expect(operandDigits.getByRole("columnheader").nth(1)).toHaveText("5-1");
    await ctx.page.getByTestId("number-theory-workspace").getByRole("button", { name: "Back to workspace" }).click();
    await ctx.page.getByTestId("projects-toggle").click();
    await ctx.page.getByTestId("project-explorer-panel").getByTestId("project-save").click();
    const exported = await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!exported) throw new Error("Project export bytes are missing.");
    await ctx.app.close();
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
    await resetSurfaceAppState(ctx.page);
    await install(exported);
    const reopened = ctx.page.getByTestId("number-theory-padic-workspace");
    const reopenedStudies = ctx.page.getByRole("region", { name: "Saved studies" });
    await reopenedStudies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 7 digits · Hensel lift" }).click();
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("ℤₚ at p=7");
    await expect(reopened.getByText("Comparing 6 and 7 requested digits.")).toBeVisible();
    await reopenedStudies.getByRole("button", { name: /ℚ at p=5/ }).click();
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("ℚₚ at p=5");
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("requested precision 8 digits");
    await reopened.getByRole("button", { name: "Edit as new study" }).click();
    await expect(reopened.getByLabel("Operand a", { exact: true })).toHaveValue("1/5");
    await expect(reopened.getByLabel("Precision digits N")).toHaveValue("8");
    const imported = core.parseMath3DProject(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    expect(imported.algebraObjects.map((item: { revisions: { kind: string }[] }) => item.revisions[0].kind).sort())
      .toEqual(["integer-ring", "rational-field"]);
    expect(imported.algebraEvidence).toHaveLength(4);
    const qpEvidence = imported.algebraEvidence.find((item: { request: { params: { domain: string } } }) =>
      item.request.params.domain === "Qp");
    expect(qpEvidence?.result.entries.sum.zeroStatus).toBe("undetermined");
    await ctx.page.getByRole("button", { name: "Switch project" }).click();
    await expect(ctx.page.getByTestId("project-explorer-panel")).toBeVisible();
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => server.close(() => done())); }
});
