import { expect as baseExpect, test, type Locator } from "@playwright/test";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "../e2e/helpers/surfaceAppHarness";

const core = require(resolve("packages/core/src/index.ts"));
const expect = baseExpect.configure({ timeout: 30_000 });
const serviceUrl = process.env.MATH3D_SAGE_SERVICE_URL ?? "http://127.0.0.1:8767";

function numberTheorySurfaceWorkspace(stableKey: string) {
  const surface = core.createSurfaceDocument({ stableKey, metadata: { title: "Study plane" },
    source: { representation: "parametric", domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false },
      v: { min: -1, max: 1, periodic: false } }, units: { length: "unitless" }, orientation: {}, parameters: {},
      branchPolicy: null, definition: { familyId: stableKey, expressions: { x: "u", y: "v", z: "0" } } } });
  return core.createMixedWorkspaceDocument({
    entries: [{ module: "surface", checkpoint: surface, expected: surface.identity, replay: null }],
    activeDocumentIds: [surface.identity.id], results: [], artifacts: [], relations: [],
    committedSelection: null, constructions: [] });
}

async function openNumberTheoryProject(ctx: LaunchedSurfaceApp,
  project: { identity: { id: string }; metadata: { title: string } }, raw: string, restoreWorkspace = true) {
  await ctx.page.evaluate(({ id, title, raw }) => {
    localStorage.setItem("math3d.project.v1", raw);
    localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
    localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
      entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
  }, { id: project.identity.id, title: project.metadata.title, raw });
  await ctx.page.reload();
  if (restoreWorkspace) {
    await ctx.page.getByTestId("projects-toggle").click();
    await ctx.page.getByTestId(`project-open-saved-${project.identity.id}`).click();
  }
  await ctx.page.getByTestId("workspace-nav-number_theory").click();
}

test("first entry opens a reusable Number Theory project and enables Run", async () => {
  test.setTimeout(180_000);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    expect(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1"))).toBeNull();
    await ctx.page.getByTestId("workspace-nav-number_theory").click();
    const workspace = ctx.page.getByTestId("number-theory-workspace");
    const run = workspace.getByRole("button", { name: "Run and save p-adic study" });
    await expect(workspace.getByRole("button", { name: "Switch project" })).toBeVisible();
    await expect(run).toBeEnabled();
    const readProject = async () => core.parseMath3DProject(await ctx!.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    const initial = await readProject();
    expect(initial.metadata.title).toBe("Number Theory");
    expect(initial.workspace.entries).toEqual([]);
    await run.click();
    await expect(workspace.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    const saved = await readProject();
    expect(saved.identity.id).toBe(initial.identity.id);
    expect(saved.algebraEvidence).toHaveLength(1);
    await ctx.page.reload();
    await ctx.page.getByTestId("workspace-nav-number_theory").click();
    await expect(workspace.getByRole("button", { name: "Switch project" })).toBeVisible();
    await expect(run).toBeEnabled();
    const reopened = await readProject();
    expect(reopened.identity.id).toBe(initial.identity.id);
    expect(reopened.algebraEvidence).toHaveLength(1);
    const count = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.project-library.v1")!).entries.length);
    expect(count).toBe(1);
    await ctx.page.screenshot({ path: test.info().outputPath("number-theory-default-project.png") });
  } finally { await closeSurfaceApp(ctx); }
});

// Opt-in through playwright.sage-live-desktop.config.ts. No intercepted HTTP responses.
test("live Sage studies save correct precision and reopen independently", async () => {
  test.setTimeout(240_000);
  const healthResponse = await fetch(`${serviceUrl}/health`);
  expect(healthResponse.ok, "Start a current direct Sage worker before running this gate.").toBe(true);
  const health = await healthResponse.json() as { engineVersion: string; operations: string[] };
  expect(health.operations).toEqual(expect.arrayContaining([
    "sage.numberTheory.padic", "sage.numberField.localExtensions"]));
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("number-theory-live-plane"),
    { stableKey: "number-theory-live-precision", title: "Live Number Theory precision" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const k = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "K"),
    revision: 1, label: "K", definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
      definingPolynomial: ["-5", "0", "1"], generator: "a" } });
  project = core.upsertMath3DProjectAlgebraObject(project, k);
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, core.serializeMath3DProject(project));
    const workspace = ctx.page.getByTestId("number-theory-workspace");
    await expect(workspace.getByText("Live Number Theory precision", { exact: true })).toBeVisible();
    await expect(workspace.getByTestId("number-theory-runtime-status")).toHaveText(`Sage worker ${health.engineVersion} ready`);
    const padic = workspace.getByTestId("number-theory-padic-workspace");
    const readEvidence = async () => core.parseMath3DProject(
      await ctx!.page.evaluate(() => localStorage.getItem("math3d.project.v1"))).algebraEvidence;
    const studyList = ctx.page.getByRole("region", { name: "Saved studies" });
    const refineTo = async (precision: number) => {
      await padic.getByLabel("Higher precision").selectOption(String(precision));
      await padic.getByRole("button", { name: "Rerun at higher precision" }).click();
      await expect(padic.getByTestId("padic-saved-result")).toContainText(`requested precision ${precision} digits`);
    };
    await padic.getByText("Optional Hensel lift").click();
    await padic.getByLabel("Polynomial coefficients, constant first").fill("-2, 0, 1");
    await padic.getByLabel("Root seed modulo p").fill("3");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("7 + O(7^6)");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("38181");
    const [original] = await readEvidence();
    await refineTo(7);
    await expect(padic.getByText("Comparing 6 and 7 requested digits.")).toBeVisible();
    await refineTo(9);
    await expect(padic.getByText("Comparing 7 and 9 requested digits.")).toBeVisible();
    const compareWith = padic.getByLabel("Compare with saved precision");
    await compareWith.selectOption({ label: "6 requested digits" });
    await expect(padic.getByText("Comparing 6 and 9 requested digits.")).toBeVisible();
    await padic.getByRole("button", { name: "Hensel root", exact: true }).click();
    await expect(padic.getByText("Certified continuation. The higher residue extends the same simple root.")).toBeVisible();
    await padic.getByRole("button", { name: "Sum", exact: true }).click();
    const sum = padic.getByRole("table", { name: "Sum digits by power of 7" });
    await expect(sum.locator("tbody tr").first().locator("td"))
      .toHaveText(["6", "5", "1", "0", "0", "0", "0", "?", "?", "?", "?"]);
    await expect(sum.locator("tbody tr").last().locator("td").nth(1)).toHaveText("8");
    await expect(sum.locator("tbody tr").last().locator('[data-digit-state="stable"]')).toHaveCount(5);
    await expect(sum.locator('[data-digit-state="new"]')).toHaveText(["0", "0", "0"]);
    await studyList.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 6 digits · Hensel lift" }).click();
    await expect(padic.getByTestId("padic-saved-result")).toContainText("7 + O(7^6)");
    await expect(padic.getByText(/^Comparing /)).toHaveCount(0);
    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await padic.getByLabel("Domain").selectOption("Qp");
    await padic.getByLabel("Prime p").fill("5");
    await padic.getByLabel("Precision digits N").fill("8");
    await padic.getByLabel("Operand a", { exact: true }).fill("1/5");
    await padic.getByLabel("Operand b", { exact: true }).fill("-1/5");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("O(5^7)");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("undetermined");
    await refineTo(11);
    const qpSum = padic.getByRole("table", { name: "Sum digits by power of 5" });
    await expect(qpSum.locator("tbody tr").last().locator("td").nth(0)).toHaveText("10");
    await expect(qpSum.locator("tbody tr").last().locator("td").nth(1)).toHaveText("0");
    await expect(qpSum.locator('[data-digit-state="new"]')).toHaveText(["0", "0", "0"]);
    await padic.getByRole("button", { name: "a", exact: true }).click();
    const qpOperand = padic.getByRole("table", { name: "a digits by power of 5" });
    await expect(qpOperand.getByRole("columnheader").nth(3)).toHaveText("5-1");
    await expect(qpOperand.locator("tbody tr").last().locator('[data-digit-state="stable"]').first()).toHaveText("1");

    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await padic.getByLabel("Operand a", { exact: true }).fill("0");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await refineTo(7);
    await padic.getByRole("button", { name: "a", exact: true }).click();
    const exactZero = padic.getByRole("table", { name: "a digits by power of 7" });
    await expect(exactZero.getByRole("cell", { name: "Exact (∞)" })).toHaveCount(2);
    await expect(exactZero.locator('[data-digit-state="new"]')).toHaveCount(0);
    await expect(padic.getByText("All coefficients are exactly zero.")).toBeVisible();
    await workspace.getByRole("button", { name: "Local extensions", exact: true }).click();
    const local = workspace.getByTestId("number-theory-local-extensions");
    const primeTable = local.getByRole("table", { name: "Quadratic prime splitting" });
    for (const [prime, splitting] of [["3", "inert"], ["5", "ramified"], ["11", "split"]]) {
      const selectPrime = primeTable.getByRole("button", { name: `Use prime ${prime}`, exact: true });
      await expect(primeTable.getByRole("row").filter({ has: ctx.page.getByRole("rowheader", { name: prime, exact: true }) }))
        .toContainText(splitting);
      await selectPrime.click();
      await local.getByRole("button", { name: "Run and save local extensions" }).click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence");
      await expect(local.getByTestId("local-extension-saved-result")).toContainText(splitting);
    }
    const raw = await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1"));
    expect(raw).not.toBeNull();
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(10);
    expect(saved.algebraEvidence.find((item: any) => item.id === original.id)).toEqual(original);
    const qp = saved.algebraEvidence.find((item: any) =>
      item.request.params.domain === "Qp" && item.request.params.precision === 8);
    expect(qp.result.entries.sum).toMatchObject({ zeroStatus: "undetermined", absolutePrecision: 7 });
    await closeSurfaceApp(ctx); ctx = null;
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, raw!);
    const reopenedStudies = ctx.page.getByRole("region", { name: "Saved studies" });
    const reopenedPadic = ctx.page.getByTestId("number-theory-padic-workspace");
    await reopenedStudies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 9 digits · Hensel lift" }).click();
    await expect(reopenedPadic.getByText("Comparing 7 and 9 requested digits.")).toBeVisible();
    await reopenedPadic.getByLabel("Compare with saved precision").selectOption({ label: "6 requested digits" });
    await expect(reopenedPadic.getByText("Comparing 6 and 9 requested digits.")).toBeVisible();
    await reopenedStudies.getByRole("button", { name: /ℚ at p=5.*8 digits/ }).click();
    await expect(ctx.page.getByTestId("padic-saved-result")).toContainText("O(5^7)");
    await ctx.page.screenshot({ path: test.info().outputPath("number-theory-live-restored.png") });
    await ctx.page.getByRole("button", { name: "Local extensions", exact: true }).click();
    await ctx.page.getByRole("table", { name: "Quadratic prime splitting" })
      .getByRole("button", { name: "Open saved study for prime 11", exact: true }).click();
    await expect(ctx.page.getByTestId("local-extension-saved-result")).toContainText("Prime ideal P2");
  } finally { await closeSurfaceApp(ctx); }
});

test("live Sage saves and reopens shifted ramified local models", async () => {
  test.setTimeout(180_000);
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("ramified-field-plane"),
    { stableKey: "ramified-generator-shifts", title: "Ramified generator shifts" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const shiftedFields = [
    { label: "Integral generator", generator: "a", polynomial: ["-1", "-1", "1"], shift: 3, local: "5, 5, 1" },
    { label: "Translated generator", generator: "b", polynomial: ["-4", "2", "1"], shift: 4, local: "20, 10, 1" },
  ].map((example) => {
    const record = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: example.polynomial, generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, record);
    return { ...example, record };
  });
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, core.serializeMath3DProject(project));
    const openLocal = async () => {
      await ctx!.page.getByRole("button", { name: "Local extensions", exact: true }).click();
      return ctx!.page.getByTestId("number-theory-local-extensions");
    };
    const selectField = async (local: Awaited<ReturnType<typeof openLocal>>, id: string) => {
      await local.getByLabel("Saved quadratic field").selectOption(id);
      return local.getByRole("table", { name: "Quadratic prime splitting" });
    };
    const expectShift = async (local: Awaited<ReturnType<typeof openLocal>>, example: typeof shiftedFields[number]) => {
      const savedModel = local.getByTestId("local-extension-saved-result");
      await expect(savedModel).toContainText(`${example.label}@1 at p=5 · ramified`);
      await expect(savedModel).toContainText(`Local uniformizer π = ${example.generator} − ${example.shift}.`);
      await expect(savedModel).toContainText(`coefficients [${example.local}]`);
      await expect(savedModel.getByText("Ramification e=2; residue degree f=1", { exact: false })).toBeVisible();
    };
    const local = await openLocal();
    for (const example of shiftedFields) {
      const table = await selectField(local, example.record.id);
      await table.getByRole("button", { name: "Use prime 5", exact: true }).click();
      await local.getByRole("button", { name: "Run and save local extensions" }).click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence");
      await expectShift(local, example);
    }

    const raw = await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1"));
    expect(raw).not.toBeNull();
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(2);
    for (const example of shiftedFields) {
      expect(saved.algebraObjects.find((entry: { id: string }) => entry.id === example.record.id).revisions[0])
        .toEqual(example.record);
      const study = saved.algebraEvidence.find((item: any) => item.request.target.objectId === example.record.id);
      expect(study.result).toMatchObject({ generatorShift: example.shift, polynomial: example.polynomial,
        target: { objectId: example.record.id, revision: 1 } });
    }
    await closeSurfaceApp(ctx); ctx = null;
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, raw!);
    const reopenedLocal = await openLocal();
    for (const example of shiftedFields) {
      const table = await selectField(reopenedLocal, example.record.id);
      await table.getByRole("button", { name: "Open saved study for prime 5", exact: true }).click();
      await expectShift(reopenedLocal, example);
    }
  } finally { await closeSurfaceApp(ctx); }
});

test("live Sage saves and reopens squarefree inert and split local models", async () => {
  test.setTimeout(300_000);
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("squarefree-field-plane"),
    { stableKey: "squarefree-local-models", title: "Squarefree local models" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const addField = (label: string, generator: string, polynomial: string[]) => {
    const record = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, generator),
      revision: 1, label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: polynomial, generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, record);
    return record;
  };
  const examples = [
    { field: addField("Scaled generator", "a", ["-45", "0", "1"]), relation: "a = 3θ", offset: "0" },
    { field: addField("Affine generator", "b", ["-44", "-2", "1"]), relation: "b = 1 + 3θ", offset: "1" },
  ];
  const splitExamples = [
    { field: addField("Scaled split generator", "c", ["-605", "0", "1"]), relation: "c = 11θ",
      prime: "11", precision: "8", radicand: "5", multiplier: "11",
      branches: [["4", "166211214", "113452306"], ["7", "48147667", "100906575"]] },
    { field: addField("Coincident original roots", "d", ["-1053", "0", "1"]), relation: "d = 9θ",
      prime: "3", precision: "2", radicand: "13", multiplier: "9",
      branches: [["1", "7", "0"], ["2", "2", "0"]] },
  ];
  const expectSplit = async (local: Locator, example: typeof splitExamples[number]) => {
    const model = local.getByTestId("local-extension-saved-result");
    const cutoff = `${example.prime}^${example.precision}`;
    await expect(model).toContainText(`${example.field.label}@1 at p=${example.prime} · split`);
    await expect(model).toContainText(`Local generator θ satisfies θ² = ${example.radicand}.`);
    await expect(model).toContainText(`Original generator ${example.relation}.`);
    for (const [residue, theta, image] of example.branches) {
      const branch = model.getByRole("listitem").filter({ hasText: `θ residue ${residue} modulo ${example.prime}.` });
      await expect(branch).toContainText(`θ root ${theta} modulo ${cutoff}.`);
      await expect(branch).toContainText(`Original generator root ${image} modulo ${cutoff}`);
    }
  };
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, core.serializeMath3DProject(project));
    const openLocal = async () => {
      await ctx!.page.getByRole("button", { name: "Local extensions", exact: true }).click();
      return ctx!.page.getByTestId("number-theory-local-extensions");
    };
    const local = await openLocal();
    const table = local.getByRole("table", { name: "Quadratic prime splitting" });
    const run = local.getByRole("button", { name: "Run and save local extensions", exact: true });
    for (const { field, relation } of examples) {
      await local.getByLabel("Saved quadratic field").selectOption(field.id);
      await expect(table.getByRole("row", { name: /^3 / })).toContainText("Uses a squarefree generator");
      await table.getByRole("button", { name: "Use prime 3", exact: true }).click();
      await run.click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence", { timeout: 60_000 });
      await expect(local.getByTestId("local-extension-saved-result")).toContainText(`Original generator ${relation}.`);
    }
    for (const example of splitExamples) {
      await local.getByLabel("Saved quadratic field").selectOption(example.field.id);
      await local.getByLabel("ℚₚ precision digits").fill(example.precision);
      const row = table.getByRole("row", { name: new RegExp(`^${example.prime} `) });
      await expect(row).toContainText("Uses a squarefree generator");
      await row.getByRole("button", { name: `Use prime ${example.prime}`, exact: true }).click();
      await run.click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence", { timeout: 60_000 });
      await expectSplit(local, example);
    }

    const raw = await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1"));
    expect(raw).not.toBeNull();
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(4);
    for (const { field, offset } of examples) {
      expect(saved.algebraObjects.find((entry: { id: string }) => entry.id === field.id).revisions[0]).toEqual(field);
      const { result } = saved.algebraEvidence.find((item: any) => item.request.target.objectId === field.id);
      expect(result.inertGenerator).toEqual({ radicand: "5", multiplier: "3", offset, denominator: 1 });
      expect(result.branches).toHaveLength(1);
      expect(result.branches[0]).toMatchObject({ ramificationIndex: 1, residueDegree: 2, idealNorm: "9" });
    }
    for (const { field, precision, radicand, multiplier, branches } of splitExamples) {
      expect(saved.algebraObjects.find((entry: { id: string }) => entry.id === field.id).revisions[0]).toEqual(field);
      const { result } = saved.algebraEvidence.find((item: any) => item.request.target.objectId === field.id);
      expect(result.splitGenerator).toEqual({ radicand, multiplier, offset: "0", denominator: 1 });
      expect(result.branches).toMatchObject(branches.map(([, theta, image]) => ({
        squarefreeRootResidue: theta, rootResidue: image, generatorResidue: "0",
        rootPrecision: Number(precision), ramificationIndex: 1, residueDegree: 1,
      })));
    }
    await closeSurfaceApp(ctx); ctx = null;
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, raw!);
    const reopened = await openLocal();
    for (const { field, relation } of examples) {
      await reopened.getByLabel("Saved quadratic field").selectOption(field.id);
      await reopened.getByRole("table", { name: "Quadratic prime splitting" })
        .getByRole("button", { name: "Open saved study for prime 3", exact: true }).click();
      const model = reopened.getByTestId("local-extension-saved-result");
      await expect(model).toContainText(`${field.label}@1 at p=3 · inert`);
      await expect(model).toContainText("Local generator θ satisfies θ² = 5.");
      await expect(model).toContainText(`Original generator ${relation}.`);
    }
    for (const example of splitExamples) {
      await reopened.getByLabel("Saved quadratic field").selectOption(example.field.id);
      await reopened.getByLabel("ℚₚ precision digits").fill(example.precision);
      await reopened.getByRole("table", { name: "Quadratic prime splitting" })
        .getByRole("button", { name: `Open saved study for prime ${example.prime}`, exact: true }).click();
      await expectSplit(reopened, example);
      const evaluation = reopened.getByRole("region", { name: "Evaluate field element" });
      await evaluation.getByLabel("Constant coefficient u").fill(example.prime === "11" ? "-44" : "-63");
      await evaluation.getByLabel("Denominator d").fill(example.prime === "11" ? "121" : "1");
      await evaluation.getByRole("button", { name: "Evaluate in both branches" }).click();
      const projections = evaluation.getByRole("table", { name: "Split branch evaluations" });
      const first = projections.getByRole("row", { name: /^P1 / });
      const second = projections.getByRole("row", { name: /^P2 / });
      if (example.prime === "11") {
        await expect(first).toContainText("15110110 + O(11^7)");
        await expect(second).toContainText("48147663/11 + O(11^7)");
      } else {
        await expect(first).toContainText("O(3^4)");
        await expect(first).toContainText("v3 = 4");
        await expect(second).toContainText("36 + O(3^4)");
      }
    }
  } finally { await closeSurfaceApp(ctx); }
});

test("live Sage saves and reopens ramified squarefree uniformizers", async () => {
  test.setTimeout(240_000);
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("ramified-index-plane"),
    { stableKey: "ramified-squarefree-models", title: "Ramified squarefree models" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const examples = [
    { label: "Scaled ramified generator", generator: "a", polynomial: ["-125", "0", "1"],
      image: "5θ", offset: "0", denominator: 1, residue: "0" },
    { label: "Affine ramified generator", generator: "b", polynomial: ["-31", "-1", "1"],
      image: "(1 + 5θ)/2", offset: "1", denominator: 2, residue: "3" },
  ].map((example) => {
    const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: example.polynomial, generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, field);
    return { ...example, field };
  });
  const healthResponse = await fetch(new URL("/health", serviceUrl), { signal: AbortSignal.timeout(30_000) });
  expect(healthResponse.ok).toBe(true);
  const workerHealth = await healthResponse.json();
  expect(workerHealth).toMatchObject({ available: true,
    operations: expect.arrayContaining(["sage.numberField.localExtensions"]) });
  let sageRuns = 0;
  let oldWorker = true;
  let online = true;
  const proxy = createServer(async (request, response) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(online ? workerHealth : { ...workerHealth, available: false, operations: [] }));
        return;
      }
      const body: Buffer[] = [];
      for await (const chunk of request) body.push(Buffer.from(chunk));
      if (request.method === "POST" && request.url === "/run") {
        sageRuns += 1;
        if (oldWorker) {
          response.writeHead(200, { "content-type": "application/json" });
          response.end(JSON.stringify({ engine: "sagemath", engineVersion: workerHealth.engineVersion,
            operation: "sage.numberField.localExtensions", success: false, latex: "", result: {}, warnings: [],
            error: "Ramified local models require a prime away from the defining power-basis index." }));
          return;
        }
      }
      const upstream = await fetch(new URL(request.url ?? "/", serviceUrl), {
        method: request.method, body: body.length ? Buffer.concat(body) : undefined,
        headers: { "content-type": "application/json" },
      });
      response.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      response.writeHead(502);
      response.end(String(error));
    }
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const address = proxy.address();
    if (!address || typeof address === "string") throw new Error("Sage test proxy did not bind.");
    const open = async (raw: string) => {
      ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
      await resetSurfaceAppState(ctx.page);
      await openNumberTheoryProject(ctx, project, raw);
      await expect(ctx.page.getByTestId("number-theory-runtime-status")).toContainText(online ? "ready" : "unavailable");
      await ctx.page.getByRole("button", { name: "Local extensions", exact: true }).click();
      return ctx.page.getByTestId("number-theory-local-extensions");
    };
    const expectModel = async (local: Locator, example: typeof examples[number]) => {
      const model = local.getByTestId("local-extension-saved-result");
      await expect(model).toContainText(`${example.label}@1 at p=5 · ramified`);
      await expect(model).toContainText("Local uniformizer θ satisfies θ² = 5.");
      await expect(model).toContainText(`Original generator ${example.generator} = ${example.image}.`);
      await expect(model).toContainText(`Original generator residue ${example.residue}`);
      await expect(model).toContainText("Ramification e=2; residue degree f=1");
    };
    const local = await open(core.serializeMath3DProject(project));
    const row = local.getByRole("table", { name: "Quadratic prime splitting" }).getByRole("row", { name: /^5 / });
    const run = local.getByRole("button", { name: "Run and save local extensions", exact: true });
    const status = local.getByTestId("local-extension-run-status");
    for (const [index, example] of examples.entries()) {
      await local.getByLabel("Saved quadratic field").selectOption(example.field.id);
      await expect(row).toContainText("ramified");
      await expect(row).toContainText("Uses a squarefree generator");
      await row.getByRole("button", { name: "Use prime 5", exact: true }).click();
      expect(sageRuns).toBe(index === 0 ? 0 : 2);
      if (oldWorker) {
        await run.click();
        await expect(status).toContainText("This Sage worker needs an update to build this squarefree local model.");
        await expect(local.getByTestId("local-extension-saved-result")).toHaveCount(0);
        oldWorker = false;
      }
      await run.click();
      await expect(status).toContainText("Saved local-extension evidence");
      await expectModel(local, example);
    }
    const raw = await local.page().evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!raw) throw new Error("Saved ramified project is missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(2);
    expect(sageRuns).toBe(3);
    for (const { field, offset, denominator, residue } of examples) {
      expect(saved.algebraObjects.find((entry: { id: string }) => entry.id === field.id).revisions[0]).toEqual(field);
      const { result } = saved.algebraEvidence.find((item: any) => item.request.target.objectId === field.id);
      expect(result.ramifiedGenerator).toEqual({ radicand: "5", multiplier: "5", offset, denominator });
      expect(result.branches).toMatchObject([{ generatorResidue: residue, ramificationIndex: 2, residueDegree: 1,
        uniformizerValuation: 1, basePrimeValuation: 2 }]);
    }
    await closeSurfaceApp(ctx); ctx = null;
    online = false;
    const reopened = await open(raw);
    for (const example of examples) {
      await reopened.getByLabel("Saved quadratic field").selectOption(example.field.id);
      await reopened.getByRole("button", { name: "Open saved study for prime 5", exact: true }).click();
      await expectModel(reopened, example);
    }
    expect(sageRuns).toBe(3);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => proxy.close(() => done())); }
});

test("Sage desktop explains repeated roots, certified branches and bounded searches from saved runs", async () => {
  test.setTimeout(240_000);
  let ctx: LaunchedSurfaceApp | null = null;
  let sageRuns = 0;
  const proxy = createServer(async (request, response) => {
    if (request.method === "POST" && request.url === "/run") sageRuns += 1;
    try {
      const body: Buffer[] = [];
      for await (const chunk of request) body.push(Buffer.from(chunk));
      const upstream = await fetch(serviceUrl.replace(/\/$/, "") + (request.url ?? "/"), {
        method: request.method, body: body.length ? Buffer.concat(body) : undefined,
        headers: { "content-type": request.headers["content-type"] ?? "application/json" },
      });
      response.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      response.writeHead(502);
      response.end(String(error));
    }
  });
  await new Promise<void>((resolve) => proxy.listen(0, "127.0.0.1", resolve));
  try {
    const address = proxy.address();
    if (!address || typeof address === "string") throw new Error("Sage test proxy did not bind.");
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
    await resetSurfaceAppState(ctx.page);
    const padic = ctx.page.getByTestId("number-theory-padic-workspace");
    const studies = ctx.page.getByRole("region", { name: "Saved studies" });
    const candidates = padic.getByRole("region", { name: "Singular Hensel candidates" });
    const matches = candidates.getByRole("table", { name: "Singular Hensel root matching" });
    const explanationLabel = (residue: string) => `Why this match? Earlier residue ${residue}`;
    const explain = (residue: string) => matches.getByLabel(explanationLabel(residue), { exact: true });
    const details = (residue: string) => matches.locator("details").filter({
      has: ctx!.page.getByLabel(explanationLabel(residue), { exact: true }),
    });
    const readEvidence = async () => core.parseMath3DProject(
      await ctx!.page.evaluate(() => localStorage.getItem("math3d.project.v1"))).algebraEvidence;
    const startAtTwo = async (coefficients: string, prime = "3") => {
      await padic.getByLabel("Prime p").fill(prime);
      await padic.getByLabel("Precision digits N").fill("2");
      await padic.getByText("Optional Hensel lift", { exact: true }).click();
      await padic.getByLabel("Polynomial coefficients, constant first").fill(coefficients);
      await padic.getByLabel("Root seed modulo p").fill("0");
      await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
      await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    };
    const refine = async (precision: string) => {
      await padic.getByLabel("Higher precision").selectOption(precision);
      await padic.getByRole("button", { name: "Rerun at higher precision" }).click();
      await expect(padic.getByTestId("padic-saved-result")).toContainText(`requested precision ${precision} digits`);
      await padic.getByRole("button", { name: "Hensel candidates", exact: true }).click();
    };

    await ctx.page.getByTestId("workspace-nav-number_theory").click();
    await startAtTwo("0, 0, 1");
    const [original] = await readEvidence();
    expect(original.result.hensel.rootResidues).toEqual(["0", "3", "6"]);
    await refine("4");
    await expect(matches.getByRole("row", { name: /^0 / })).toContainText("Ambiguous match");
    await expect(matches.getByText("No continuation", { exact: true })).toHaveCount(2);
    await expect(matches.getByText("Certified continuation", { exact: true })).toHaveCount(0);
    await expect(padic.getByRole("table", { name: "Hensel root digits by power of 3" })).toHaveCount(0);
    expect(sageRuns).toBe(2);
    const repeated = await readEvidence();
    await explain("0").click();
    await expect(details("0").getByRole("heading", { name: "0 certified branches" })).toBeVisible();
    await expect(details("0").getByRole("heading", { name: "9 unresolved candidates" })).toBeVisible();
    await expect(details("0").getByText("The derivative at these residues is zero.")).toBeVisible();
    await expect(details("0").getByText(/Derivative valuation 2 requires checked precision 5/)).toBeVisible();
    await explain("3").click();
    await expect(details("3").getByText("No residue at checked cutoff 4 reduces to 3 modulo 9.")).toBeVisible();
    expect(sageRuns).toBe(2);
    expect(await readEvidence()).toEqual(repeated);

    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await startAtTwo("-9, 0, 1");
    await refine("4");
    await expect(matches.getByRole("row", { name: /^3 / })).toContainText("Certified continuation");
    await expect(matches.getByRole("row", { name: /^6 / })).toContainText("Certified continuation");
    await expect(matches.getByRole("row", { name: /^0 / })).toContainText("No continuation");

    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await startAtTwo("-81, 0, 1");
    await refine("5");
    const checkTwoBranches = async () => {
      await explain("0").click();
      const evidence = details("0");
      await expect(evidence.getByRole("heading", { name: "2 certified branches" })).toBeVisible();
      await expect(evidence.getByRole("heading", { name: "0 unresolved candidates" })).toBeVisible();
      for (const residue of ["9", "18"]) {
        await expect(evidence.getByText(new RegExp(`^Class ${residue} mod 3`)).locator("sup")).toHaveText("3");
        await expect(evidence.getByText(new RegExp(`^Guaranteed root agreement ${residue} mod 3`)).locator("sup")).toHaveText("3");
      }
      await expect(evidence.getByText(/^9 matching residues/)).toHaveCount(2);
    };
    await checkTwoBranches();
    expect(sageRuns).toBe(6);

    await padic.getByRole("button", { name: "New study", exact: true }).click();
    await startAtTwo("0, 0, 0, 0, 1", "31");
    await refine("6");
    await expect(candidates).toContainText("2 of 6 requested powers checked");
    await expect(candidates).toContainText("Root matching is unresolved at the requested precision.");
    await expect(matches).toHaveCount(0);

    const saved = await readEvidence();
    expect(saved).toHaveLength(8);
    expect(sageRuns).toBe(8);
    expect(saved.find((study: typeof original) => study.id === original.id)).toEqual(original);
    await ctx.page.reload();
    await ctx.page.getByTestId("workspace-nav-number_theory").click();
    await studies.getByRole("button", { name: /5 digits · Hensel candidates \[-81, 0, 1\]/ }).click();
    await padic.getByRole("button", { name: "Hensel candidates", exact: true }).click();
    await checkTwoBranches();
    expect(await readEvidence()).toEqual(saved);
    expect(sageRuns).toBe(8);
  } finally {
    await closeSurfaceApp(ctx);
    await new Promise<void>((resolve) => proxy.close(() => resolve()));
  }
});

test("live Sage checks quadratic element valuations and principal ideals and reopens evidence offline", async () => {
  test.setTimeout(300_000);
  const healthResponse = await fetch(new URL("/health", serviceUrl), { signal: AbortSignal.timeout(30_000) });
  expect(healthResponse.ok).toBe(true);
  const workerHealth = await healthResponse.json();
  expect(workerHealth).toMatchObject({ available: true,
    operations: expect.arrayContaining(["sage.numberField.primeDecomposition"]) });
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("prime-valuations-plane"),
    { stableKey: "prime-valuations", title: "Prime-ideal valuations" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const examples = [
    { label: "Squarefree field", generator: "a", polynomial: ["-5", "0", "1"], u: "-4", v: "1", d: "11", principal: null },
    { label: "Scaled field", generator: "b", polynomial: ["-605", "0", "1"], u: "-44", v: "1", d: "121", principal: null },
    { label: "Principal ideal field", generator: "c", polynomial: ["-5", "0", "1"], u: "-63", v: "24", d: "11",
      principal: { clearing: "11", norm: "9", exponents: [[3, 1], [11, -1], [11, 1]] } },
    { label: "Unit ideal field", generator: "d", polynomial: ["-5", "0", "1"], u: "1", v: "1", d: "2",
      principal: { clearing: "1", norm: "-1", exponents: [] } },
    { label: "Large prime ideal field", generator: "e", polynomial: ["-5", "0", "1"], u: "-14", v: "1", d: "1",
      principal: { clearing: "1", norm: "191", exponents: [[191, 1]] } },
  ].map((example) => {
    const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: example.polynomial, generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, field);
    return { ...example, field };
  });
  let online = true;
  let sageRuns = 0;
  const proxy = createServer(async (request, response) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(online ? workerHealth : { ...workerHealth, available: false, operations: [] }));
        return;
      }
      if (request.method === "POST" && request.url === "/run") sageRuns += 1;
      if (!online) { response.writeHead(503).end(); return; }
      const body: Buffer[] = [];
      for await (const chunk of request) body.push(Buffer.from(chunk));
      const upstream = await fetch(new URL(request.url ?? "/", serviceUrl), {
        method: request.method, body: body.length ? Buffer.concat(body) : undefined,
        headers: { "content-type": "application/json" },
      });
      response.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      response.writeHead(502).end(String(error));
    }
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const address = proxy.address();
    if (!address || typeof address === "string") throw new Error("Sage test proxy did not bind.");
    const open = async (raw: string) => {
      ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
      await resetSurfaceAppState(ctx.page);
      await openNumberTheoryProject(ctx, project, raw);
      return ctx.page.getByTestId("number-theory-workspace");
    };
    const select = async (workspace: Locator, label: string) => {
      await workspace.getByRole("button", { name: "Structures", exact: true }).click();
      await workspace.getByTestId("cas-structures-explorer").locator(".sage-structure-list")
        .getByRole("button", { name: new RegExp(`^${label} @1`) }).click();
      await workspace.getByRole("button", { name: "Operations", exact: true }).click();
      return workspace.getByTestId("cas-object-operations");
    };
    const verify = async (workspace: Locator, example: typeof examples[number]) => {
      const evidence = workspace.getByTestId("cas-evidence-result");
      await expect(evidence).toContainText(`(${example.u} + ${example.v}·${example.generator})/${example.d}`);
      if (example.principal) {
        const fact = (name: string) => evidence.locator("dt").filter({ hasText: new RegExp(`^${name}$`) })
          .locator("xpath=following-sibling::dd");
        await expect(fact("Least clearing integer")).toHaveText(example.principal.clearing);
        await expect(fact("Element norm to QQ")).toHaveText(example.principal.norm);
        const list = fact("Principal fractional ideal");
        await expect(list.locator("li")).toHaveCount(example.principal.exponents.length);
        if (!example.principal.exponents.length) {
          await expect(fact("Integrality")).toHaveText("Unit");
          await expect(list).toHaveText("Unit ideal");
        }
        for (const [prime, exponent] of example.principal.exponents) {
          const suffix = exponent < 0 ? " · nonintegral" : "";
          await expect(list.getByText(new RegExp(`^p=${prime} · .* · exponent ${exponent}${suffix}$`))).toBeVisible();
        }
        return;
      }
      await expect(evidence).toContainText("1/11");
      await expect(evidence).toContainText("valuation 0 · unit");
      await expect(evidence).toContainText("valuation -1 · nonintegral");
      await expect(evidence).toContainText("v_11(N(x)) = -1");
    };
    const workspace = await open(core.serializeMath3DProject(project));
    for (const [index, example] of examples.entries()) {
      const operations = await select(workspace, example.label);
      await operations.getByRole("button", { name: "Select Prime ideal decomposition" }).click();
      if (example.principal) {
        await operations.getByRole("checkbox", { name: "Factor principal fractional ideal" }).check();
        await expect(operations.getByLabel("Rational prime p (2–97)")).toHaveCount(0);
      } else {
        await operations.getByLabel("Rational prime p (2–97)").fill("11");
        await operations.getByRole("checkbox", { name: "Check a field element" }).check();
      }
      await operations.getByLabel("Constant coefficient u").fill(example.u);
      await operations.getByLabel("Generator coefficient v").fill(example.v);
      const run = operations.getByRole("button", { name: "Run and save evidence" });
      if (index === 0) {
        await operations.getByLabel("Denominator d").fill("0");
        await run.click();
        await expect(operations.getByTestId("cas-object-run-status")).toContainText("denominator from 1 to 4096");
        expect(sageRuns).toBe(0);
      }
      await operations.getByLabel("Denominator d").fill(example.d);
      await run.click();
      await expect(operations.getByTestId("cas-object-run-status")).toContainText("Saved Prime ideal decomposition evidence",
        { timeout: 60_000 });
      await verify(workspace, example);
    }
    const raw = await workspace.page().evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!raw) throw new Error("Saved valuation project is missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(examples.length);
    expect(sageRuns).toBe(examples.length);
    for (const example of examples) {
      const { result } = saved.algebraEvidence.find((item: any) => item.request.target.objectId === example.field.id);
      if (example.principal) {
        expect(result.principalIdeal).toMatchObject({ element: { coefficients: [example.u, example.v], denominator: example.d },
          norm: example.principal.norm, clearingInteger: example.principal.clearing });
        if (example.principal.clearing === "11") expect(result.principalIdeal.primes).toMatchObject([
            { prime: 3, factors: [{ elementValuation: 1 }] },
            { prime: 11, factors: expect.arrayContaining([
              expect.objectContaining({ numeratorOrder: 2, denominatorOrder: 1, elementValuation: 1 }),
              expect.objectContaining({ numeratorOrder: 0, denominatorOrder: 1, elementValuation: -1 }),
            ]) },
        ]);
        continue;
      }
      expect(result.elementAtPrime).toEqual({ coefficients: [example.u, "1"], denominator: example.d,
        norm: "1/11", normValuation: -1 });
      expect(result.factors.map((factor: any) => factor.elementValuation).sort()).toEqual([-1, 0]);
    }
    await closeSurfaceApp(ctx); ctx = null;
    online = false;
    const reopened = await open(raw);
    for (const example of examples) {
      const operations = await select(reopened, example.label);
      await operations.getByRole("button", { name: "Inspect saved result" }).click();
      await verify(reopened, example);
    }
    expect(sageRuns).toBe(examples.length);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => proxy.close(() => done())); }
});

async function startNumberFieldTestWorker(operation = "sage.numberField.elementDossier") {
  const healthResponse = await fetch(new URL("/health", serviceUrl), { signal: AbortSignal.timeout(30_000) });
  expect(healthResponse.ok).toBe(true);
  const workerHealth = await healthResponse.json();
  expect(workerHealth).toMatchObject({ available: true, operations: expect.arrayContaining([operation]) });
  let online = true;
  let sageRuns = 0;
  const proxy = createServer(async (request, response) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify(online ? workerHealth : { ...workerHealth, available: false, operations: [] }));
        return;
      }
      if (request.method === "POST" && request.url === "/run") sageRuns += 1;
      if (!online) { response.writeHead(503).end(); return; }
      const body: Buffer[] = [];
      for await (const chunk of request) body.push(Buffer.from(chunk));
      const upstream = await fetch(new URL(request.url ?? "/", serviceUrl), {
        method: request.method, body: body.length ? Buffer.concat(body) : undefined,
        headers: { "content-type": "application/json", connection: "close" },
      });
      response.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (error) {
      console.error("Sage test proxy failed", error);
      response.writeHead(502).end(String(error));
    }
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  const address = proxy.address();
  if (!address || typeof address === "string") throw new Error("Sage test proxy did not bind.");
  return {
    url: `http://127.0.0.1:${address.port}`,
    runs: () => sageRuns,
    disconnect: () => { online = false; },
    close: () => new Promise<void>((done) => proxy.close(() => done())),
  };
}

test("live Sage proves split valuations from saved models offline", async () => {
  test.setTimeout(300_000);
  const workspace = core.createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
    artifacts: [], relations: [], committedSelection: null, constructions: [] });
  let project = core.createMath3DProject(workspace,
    { stableKey: "split-valuation-proof", title: "Split valuation proof" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const examples = [
    { generator: "a", constant: "-5", prime: 11 },
    { generator: "b", constant: "-1053", prime: 3 },
  ].map((example) => {
    const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.generator, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: [example.constant, "0", "1"], generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, field);
    return { ...example, id: field.id };
  });
  const worker = await startNumberFieldTestWorker("sage.numberField.localExtensions");
  let ctx: LaunchedSurfaceApp | null = null;
  const open = async (raw: string) => {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: worker.url });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, raw, false);
    const numberTheory = ctx.page.getByTestId("number-theory-workspace");
    await numberTheory.getByRole("button", { name: "Local extensions", exact: true }).click();
    return numberTheory;
  };
  const choose = async (local: Locator, id: string, buttonName: string) => {
    await local.getByLabel("Saved quadratic field").selectOption(id);
    await local.getByLabel("ℚₚ precision digits").fill("2");
    await local.getByRole("table", { name: "Quadratic prime splitting" })
      .getByRole("button", { name: buttonName, exact: true }).click();
  };
  const verify = async (local: Locator, { u, d, first, second, cutoff, norm }: {
    u: string; d: string; first: string; second: string; cutoff: string; norm: string;
  }) => {
    const form = local.getByRole("region", { name: "Evaluate field element" });
    await form.getByLabel("Constant coefficient u").fill(u);
    await form.getByLabel("Generator coefficient v").fill("1");
    await form.getByLabel("Denominator d").fill(d);
    await form.getByRole("button", { name: "Evaluate in both branches" }).click();
    const table = form.getByRole("table", { name: "Split branch evaluations" });
    const firstBranch = table.getByRole("row", { name: /^P1 / });
    await expect(firstBranch.getByRole("cell", { name: cutoff, exact: true })).toBeVisible();
    await expect(firstBranch).toContainText(first);
    await expect(firstBranch).toContainText(norm);
    await expect(table.getByRole("row", { name: /^P2 / })).toContainText(second);
  };
  const readSaved = (numberTheory: Locator) => numberTheory.page().evaluate(
    (id: string) => localStorage.getItem(`math3d.project.v1.payload.${id}`), project.identity.id);
  try {
    const online = await open(core.serializeMath3DProject(project));
    const local = online.getByTestId("number-theory-local-extensions");
    for (const { id, prime } of examples) {
      await choose(local, id, `Use prime ${prime}`);
      await local.getByRole("button", { name: "Run and save local extensions", exact: true }).click();
      await expect(local.getByTestId("local-extension-run-status"))
        .toContainText("Saved local-extension evidence", { timeout: 60_000 });
    }
    const raw = await readSaved(online);
    if (!raw) throw new Error("The saved split studies are missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(2);
    const scaled = saved.algebraEvidence.find((study: { request: { target: { objectId: string } } }) =>
      study.request.target.objectId === examples[1].id);
    expect(scaled?.result.branches).toMatchObject([{ rootResidue: "0" }, { rootResidue: "0" }]);
    expect(worker.runs()).toBe(2);
    await closeSurfaceApp(ctx); ctx = null;
    worker.disconnect();
    const reopened = await open(raw);
    await expect(reopened.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
    const offline = reopened.getByTestId("number-theory-local-extensions");
    await choose(offline, examples[0].id, "Open saved study for prime 11");
    await verify(offline, { u: "-1258", d: "1", cutoff: "O(11^2)", first: "v11 = 3", second: "v11 = 0",
      norm: "From norm 1582559. Subtract the other branch's valuation 0 from the norm valuation 3." });
    await verify(offline, { u: "-1258", d: "1331", cutoff: "O(11^-1)", first: "v11 = 0", second: "v11 = -3",
      norm: "From norm 1189/1331. Subtract the other branch's valuation -3 from the norm valuation -3." });
    await choose(offline, examples[1].id, "Open saved study for prime 3");
    await verify(offline, { u: "-144", d: "1", cutoff: "O(3^4)", first: "v3 = 7", second: "v3 = 2",
      norm: "From norm 19683. Subtract the other branch's valuation 2 from the norm valuation 9." });
    expect(worker.runs()).toBe(2);
    expect(core.parseMath3DProject(await readSaved(reopened)).algebraEvidence).toEqual(saved.algebraEvidence);
  } finally { await closeSurfaceApp(ctx); await worker.close(); }
});

test("live Sage verifies split, inert and ramified local models offline", async () => {
  test.setTimeout(300_000);
  const workspace = core.createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [],
    artifacts: [], relations: [], committedSelection: null, constructions: [] });
  let project = core.createMath3DProject(workspace,
    { stableKey: "split-dyadic", title: "Quadratic 2-adic models" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const field = (label: string, generator: string, constant: string, linear = "0") => {
    const record = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, label),
      revision: 1, label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: [constant, linear, "1"], generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, record);
    return record;
  };
  const examples = [
    { record: field("Split at 2", "a", "-17"), scale: 1, relation: "a = -1 + 2ω" },
    { record: field("Scaled split at 2", "b", "-153"), scale: 3, relation: "b = -3 + 6ω" },
  ];
  const ramifiedExamples = [
    { record: field("Gaussian at 2", "a", "1"), relation: "a = 1 + π", polynomial: "2, 2, 1", residue: "1",
      elements: [
        { u: "1", v: "1", d: "2", valuation: "-1", residue: null, coefficient: "1/2" },
        { u: "0", v: "1", d: "1", valuation: "0", residue: "1", coefficient: "1" },
        { u: "0", v: "0", d: "2", valuation: "∞ (exact zero)", residue: "0", coefficient: "0" },
      ] },
    { record: field("Scaled Gaussian at 2", "b", "4"), relation: "b = 2 + 2π", polynomial: "2, 2, 1", residue: "0",
      elements: [{ u: "-2", v: "1", d: "2", valuation: "1", residue: "0", coefficient: "1" }] },
    { record: field("Square root of two at 2", "c", "-2"), relation: "c = π", polynomial: "-2, 0, 1", residue: "0",
      elements: [] },
  ];
  const shiftedAtFive = field("Shifted at 5", "t", "-1", "-1");
  const scaledAtThree = field("Scaled inert at 3", "b", "-45");
  const inertExamples = [
    { record: field("Inert at 2", "a", "-5"), relation: "a = -1 + 2ω", residue: "1", omegaOverThree: ["1", "1", "6"] },
    { record: field("Scaled inert at 2", "b", "-20"), relation: "b = -2 + 4ω", residue: "0", omegaOverThree: ["2", "1", "12"] },
    { record: field("Integral inert generator at 2", "c", "-1", "-1"), relation: "c = ω", residue: "ω̄",
      omegaOverThree: ["0", "1", "3"] },
  ];
  const expectedStudies = examples.length + ramifiedExamples.length + inertExamples.length + 2;
  const worker = await startNumberFieldTestWorker("sage.numberField.localExtensions");
  let ctx: LaunchedSurfaceApp | null = null;
  const open = async (raw: string) => {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: worker.url });
    await resetSurfaceAppState(ctx.page);
    // Number Theory opens this algebra-only Project from its active saved snapshot.
    await openNumberTheoryProject(ctx, project, raw, false);
    const workspace = ctx.page.getByTestId("number-theory-workspace");
    await workspace.getByRole("button", { name: "Local extensions", exact: true }).click();
    return workspace;
  };
  const select = async (local: Locator, id: string) => {
    await local.getByLabel("Saved quadratic field").selectOption(id);
    await local.getByLabel("ℚₚ precision digits").fill("6");
  };
  const verify = async (local: Locator, relation: string) => {
    const model = local.getByTestId("local-extension-saved-result");
    await expect(model).toContainText("p=2 · split");
    await expect(model).toContainText(`Original generator ${relation}.`);
    await expect(model).toContainText("ω residue 0 modulo 2. ω root 12 modulo 2^6.");
    await expect(model).toContainText("ω residue 1 modulo 2. ω root 53 modulo 2^6.");
  };
  const verifyInert = async (local: Locator, { relation, residue }: typeof inertExamples[number]) => {
    const model = local.getByTestId("local-extension-saved-result");
    await expect(model).toContainText("p=2 · inert");
    await expect(model).toContainText(`Original generator ${relation}.`);
    await expect(model).toContainText("Integral generator polynomial coefficients [-1, -1, 1]");
    await expect(model).toContainText("Residue field 𝔽₄ has basis (1, ω̄) with ω̄² + ω̄ + 1 = 0.");
    await expect(model).toContainText("Ramification e=1; residue degree f=2");
    await expect(model).toContainText(`Original generator residue ${residue}`);
    await expect(model).toContainText("(valuation 1); v(p)=1");
    await expect(model.getByRole("button", { name: "Evaluate in inert field" })).toBeVisible();
  };
  const evaluateInert = async (local: Locator, [u, v, d]: readonly string[], expected: {
    constant: string; coefficient: string; valuation: string; status: string;
    residue: string | null; expansion: string | null; cutoff?: number; relation?: string;
  }, prime = 2) => {
    const form = local.getByRole("region", { name: "Evaluate field element" });
    await form.getByLabel("Constant coefficient u").fill(u);
    await form.getByLabel("Generator coefficient v").fill(v);
    await form.getByLabel("Denominator d").fill(d);
    await form.getByRole("button", { name: "Evaluate in inert field" }).click();
    const result = form.getByRole("region", { name: "Inert element evaluation" });
    const fact = (name: string) => result.getByText(name, { exact: true }).locator("xpath=following-sibling::dd[1]");
    await expect(fact("Constant term (exact)")).toHaveText(expected.constant);
    await expect(fact("Coefficient of ω (exact)")).toHaveText(expected.coefficient);
    if (expected.relation) await expect(fact("Integral basis relation")).toHaveText(expected.relation);
    await expect(fact(`Normalized valuation v${prime}`)).toHaveText(expected.valuation);
    await expect(fact("Local status")).toHaveText(expected.status);
    if (expected.residue === null) await expect(fact(`Residue modulo ${prime}`)).toHaveCount(0);
    else await expect(fact(`Residue modulo ${prime}`)).toHaveText(expected.residue);
    if (expected.expansion === null) await expect(fact("Value in the local field")).toHaveCount(0);
    else {
      await expect(fact("Value in the local field")).toHaveText(expected.expansion);
      await expect(fact("Precision")).toHaveText(`Relative precision 6; absolute cutoff ${expected.cutoff}.`);
    }
  };
  const verifyRamified = async (local: Locator, { relation, polynomial, residue }: typeof ramifiedExamples[number]) => {
    const model = local.getByTestId("local-extension-saved-result");
    await expect(model).toContainText("p=2 · ramified");
    await expect(model).toContainText(`Eisenstein polynomial coefficients [${polynomial}]`);
    await expect(model).toContainText(`Original generator ${relation}.`);
    await expect(model).toContainText("Ramification e=2; residue degree f=1");
    await expect(model).toContainText(`Original generator residue ${residue}`);
    await expect(model).toContainText("(valuation 1); v(p)=2");
  };
  const evaluateRamified = async (local: Locator, element: typeof ramifiedExamples[number]["elements"][number]) => {
    const form = local.getByRole("region", { name: "Evaluate field element" });
    await form.getByLabel("Constant coefficient u").fill(element.u);
    await form.getByLabel("Generator coefficient v").fill(element.v);
    await form.getByLabel("Denominator d").fill(element.d);
    await form.getByRole("button", { name: "Evaluate in ramified field" }).click();
    const result = form.getByRole("region", { name: "Ramified element evaluation" });
    const fact = (name: string) => result.getByText(name, { exact: true }).locator("xpath=following-sibling::dd[1]");
    await expect(fact("Normalized valuation vπ")).toHaveText(element.valuation);
    await expect(fact("Coefficient of π (exact)")).toHaveText(element.coefficient);
    if (element.residue === null) await expect(fact("Residue modulo π")).toHaveCount(0);
    else await expect(fact("Residue modulo π")).toHaveText(element.residue);
  };
  try {
    const workspace = await open(core.serializeMath3DProject(project));
    const local = workspace.getByTestId("number-theory-local-extensions");
    const table = local.getByRole("table", { name: "Quadratic prime splitting" });
    const primeTwo = table.getByRole("row", { name: /^2 / });
    const run = local.getByRole("button", { name: "Run and save local extensions", exact: true });
    for (const example of inertExamples) {
      await select(local, example.record.id);
      await expect(primeTwo.getByRole("cell", { name: "inert", exact: true })).toBeVisible();
      await primeTwo.getByRole("button", { name: "Use prime 2", exact: true }).click();
      await run.click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence",
        { timeout: 60_000 });
      await verifyInert(local, example);
    }
    for (const example of examples) {
      await select(local, example.record.id);
      await primeTwo.getByRole("button", { name: "Use prime 2", exact: true }).click();
      await run.click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence",
        { timeout: 60_000 });
      await verify(local, example.relation);
    }
    for (const example of ramifiedExamples) {
      await select(local, example.record.id);
      await primeTwo.getByRole("button", { name: "Use prime 2", exact: true }).click();
      await run.click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence",
        { timeout: 60_000 });
      await verifyRamified(local, example);
    }
    await select(local, shiftedAtFive.id);
    await table.getByRole("button", { name: "Use prime 5", exact: true }).click();
    await run.click();
    await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence",
      { timeout: 60_000 });
    await select(local, scaledAtThree.id);
    await table.getByRole("button", { name: "Use prime 3", exact: true }).click();
    await run.click();
    await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence",
      { timeout: 60_000 });
    await expect(local.getByTestId("local-extension-saved-result")).toContainText("p=3 · inert");
    const raw = await workspace.page().evaluate((id: string) => localStorage.getItem(`math3d.project.v1.payload.${id}`), project.identity.id);
    if (!raw) throw new Error("The saved 2-adic Project is missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(expectedStudies);
    expect(worker.runs()).toBe(expectedStudies);
    await closeSurfaceApp(ctx); ctx = null;
    worker.disconnect();
    const reopened = await open(raw);
    await expect(reopened.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
    const offline = reopened.getByTestId("number-theory-local-extensions");
    for (const example of inertExamples) {
      await select(offline, example.record.id);
      await offline.getByRole("button", { name: "Open saved study for prime 2", exact: true }).click();
      await verifyInert(offline, example);
      await evaluateInert(offline, example.omegaOverThree, { constant: "0", coefficient: "1/3", valuation: "0",
        status: "Unit", residue: "ω̄", expansion: "43ω + O(2^6)", cutoff: 6 });
    }
    await select(offline, inertExamples[0].record.id);
    await offline.getByRole("button", { name: "Open saved study for prime 2", exact: true }).click();
    await evaluateInert(offline, ["1", "1", "4"], { constant: "0", coefficient: "1/2", valuation: "-1",
      status: "Nonintegral", residue: null, expansion: "ω/2 + O(2^5)", cutoff: 5 });
    await evaluateInert(offline, ["3", "1", "2"], { constant: "1", coefficient: "1", valuation: "0",
      status: "Unit", residue: "1 + ω̄", expansion: "1 + ω + O(2^6)", cutoff: 6 });
    await evaluateInert(offline, ["0", "0", "1"], { constant: "0", coefficient: "0", valuation: "∞ (exact zero)",
      status: "Exact zero", residue: "0", expansion: null });
    await select(offline, scaledAtThree.id);
    await offline.getByRole("button", { name: "Open saved study for prime 3", exact: true }).click();
    await evaluateInert(offline, ["3", "1", "30"], { constant: "0", coefficient: "1/5", valuation: "0",
      status: "Unit", residue: "2ω̄", expansion: "146ω + O(3^6)", cutoff: 6, relation: "b = -3 + 6ω" }, 3);
    await evaluateInert(offline, ["3", "1", "18"], { constant: "0", coefficient: "1/3", valuation: "-1",
      status: "Nonintegral", residue: null, expansion: "ω/3 + O(3^5)", cutoff: 5 }, 3);
    for (const { record, relation, scale } of examples) {
      await select(offline, record.id);
      await offline.getByRole("button", { name: "Open saved study for prime 2", exact: true }).click();
      await verify(offline, relation);
      const evaluation = offline.getByRole("region", { name: "Evaluate field element" });
      await evaluation.getByLabel("Constant coefficient u").fill(String(scale));
      await evaluation.getByLabel("Denominator d").fill(String(2 * scale));
      await evaluation.getByRole("button", { name: "Evaluate in both branches" }).click();
      const projections = evaluation.getByRole("table", { name: "Split branch evaluations" });
      await expect(projections.getByRole("row", { name: /^P1 / })).toContainText("12 + O(2^6)");
      await expect(projections.getByRole("row", { name: /^P2 / })).toContainText("53 + O(2^6)");
    }
    for (const example of ramifiedExamples) {
      await select(offline, example.record.id);
      await offline.getByRole("button", { name: "Open saved study for prime 2", exact: true }).click();
      await verifyRamified(offline, example);
      for (const element of example.elements) await evaluateRamified(offline, element);
    }
    await select(offline, shiftedAtFive.id);
    await offline.getByRole("button", { name: "Open saved study for prime 5", exact: true }).click();
    await expect(offline.getByTestId("local-extension-saved-result")).toContainText("Local uniformizer π = t − 3.");
    await evaluateRamified(offline, { u: "-3", v: "1", d: "5", valuation: "-1", residue: null, coefficient: "1/5" });
    expect(worker.runs()).toBe(expectedStudies);
    const after = await reopened.page().evaluate((id: string) => localStorage.getItem(`math3d.project.v1.payload.${id}`), project.identity.id);
    expect(core.parseMath3DProject(after).algebraEvidence).toEqual(saved.algebraEvidence);
  } finally { await closeSurfaceApp(ctx); await worker.close(); }
});

async function selectNumberFieldOperations(workspace: Locator, label: string) {
  await workspace.getByRole("button", { name: "Structures", exact: true }).click();
  await workspace.getByTestId("cas-structures-explorer").locator(".sage-structure-list")
    .getByRole("button", { name: new RegExp(`^${label} @1`) }).click();
  await workspace.getByRole("button", { name: "Operations", exact: true }).click();
  return workspace.getByTestId("cas-object-operations");
}

test("live Sage saves real quadratic unit decompositions and opens them offline", async () => {
  test.setTimeout(300_000);
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("real-quadratic-units-plane"),
    { stableKey: "real-quadratic-units", title: "Real quadratic units" });
  const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, q);
  const examples = [
    { label: "Real field", generator: "a", constant: "-5", u: "11", v: "5", d: "2",
      fundamental: "(1 + 1·a)/2", norm: "-1", status: "Unit" },
    { label: "Scaled real field", generator: "b", constant: "-605", u: "121", v: "5", d: "22",
      fundamental: "(11 + 1·b)/22", norm: "-1", status: "Unit" },
    { label: "Nonintegral example", generator: "c", constant: "-5", u: "-21", v: "8", d: "11",
      fundamental: "(1 + 1·c)/2", norm: "1", status: "Nonintegral" },
  ].map((example) => {
    const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.label, definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
        definingPolynomial: [example.constant, "0", "1"], generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, field);
    return { ...example, field };
  });
  const worker = await startNumberFieldTestWorker();
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const open = async (raw: string) => {
      ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: worker.url });
      await resetSurfaceAppState(ctx.page);
      await openNumberTheoryProject(ctx, project, raw);
      return ctx.page.getByTestId("number-theory-workspace");
    };
    const verify = async (workspace: Locator, example: typeof examples[number]) => {
      const evidence = workspace.getByTestId("cas-evidence-result");
      const fact = (name: string) => evidence.locator("dt").filter({ hasText: new RegExp(`^${name}$`) })
        .locator("xpath=following-sibling::dd");
      await expect(evidence.getByRole("heading", { name: "Real quadratic units" })).toBeVisible();
      await expect(fact("Fundamental unit ε")).toHaveText(example.fundamental);
      await expect(fact("Fundamental unit norm")).toHaveText("-1");
      await expect(fact("Element norm to QQ")).toHaveText(example.norm);
      await expect(fact("Unit status")).toHaveText(example.status);
      if (example.status === "Unit") await expect(fact("Unit decomposition")).toHaveText("x = ε^5");
      else await expect(fact("Unit decomposition")).toHaveCount(0);
    };
    const workspace = await open(core.serializeMath3DProject(project));
    for (const example of examples) {
      const operations = await selectNumberFieldOperations(workspace, example.label);
      await operations.getByRole("button", { name: "Select Norm, trace and embeddings" }).click();
      await operations.getByRole("checkbox", { name: "Real quadratic units" }).check();
      await expect(operations.getByLabel("Constant coefficient u")).toHaveCount(0);
      await operations.getByRole("checkbox", { name: "Check a field element" }).check();
      await operations.getByLabel("Constant coefficient u").fill(example.u);
      await operations.getByLabel("Generator coefficient v").fill(example.v);
      await operations.getByLabel("Denominator d").fill(example.d);
      await operations.getByRole("button", { name: "Run and save evidence" }).click();
      await expect(operations.getByTestId("cas-object-run-status")).toContainText("Saved Real quadratic units evidence",
        { timeout: 60_000 });
      await verify(workspace, example);
    }
    const raw = await workspace.page().evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!raw) throw new Error("Saved unit Project is missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(examples.length);
    expect(worker.runs()).toBe(examples.length);
    await closeSurfaceApp(ctx); ctx = null;
    worker.disconnect();
    const reopened = await open(raw);
    for (const example of examples) {
      const operations = await selectNumberFieldOperations(reopened, example.label);
      await operations.getByRole("button", { name: "Inspect saved result" }).click();
      await verify(reopened, example);
    }
    expect(worker.runs()).toBe(examples.length);
  } finally { await closeSurfaceApp(ctx); await worker.close(); }
});

test("live Sage solves integral norm equations and reopens both outcomes offline", async () => {
  test.setTimeout(240_000);
  let project = core.createMath3DProject(numberTheorySurfaceWorkspace("norm-equations-plane"),
    { stableKey: "norm-equations", title: "Integral norm equations" });
  const parent = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
    revision: 1, label: "Q", definition: { kind: "rational-field" } });
  project = core.upsertMath3DProjectAlgebraObject(project, parent);
  const examples = [
    { label: "Norm eleven field", generator: "a", norm: "11", families: 2 },
    { label: "Norm three field", generator: "b", norm: "3", families: 0 },
  ].map((example) => {
    const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, example.generator),
      revision: 1, label: example.label, definition: { kind: "number-field", baseField: { objectId: parent.id, revision: 1 },
        definingPolynomial: ["-5", "0", "1"], generator: example.generator } });
    project = core.upsertMath3DProjectAlgebraObject(project, field);
    return { ...example, field };
  });
  const worker = await startNumberFieldTestWorker();
  let ctx: LaunchedSurfaceApp | null = null;
  const open = async (raw: string) => {
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: worker.url });
    await resetSurfaceAppState(ctx.page);
    await openNumberTheoryProject(ctx, project, raw);
    return ctx.page.getByTestId("number-theory-workspace");
  };
  const verify = async (workspace: Locator, example: typeof examples[number]) => {
    const evidence = workspace.getByTestId("cas-evidence-result");
    const fact = (name: string) => evidence.locator("dt").filter({ hasText: new RegExp(`^${name}$`) })
      .locator("xpath=following-sibling::dd");
    await expect(evidence.getByRole("heading", { name: "Norm equation" })).toBeVisible();
    await expect(fact("Target norm")).toHaveText(example.norm);
    await expect(fact("Norm-one step η")).toHaveText(`(3 + 1·${example.generator})/2`);
    await expect(fact("Solution families").getByRole("listitem")).toHaveCount(example.families);
    if (example.families === 0) await expect(fact("Solution families")).toHaveText("No integral solutions");
    else await expect(fact("Elements in each family")).toContainText("±r·η^n");
  };
  try {
    const workspace = await open(core.serializeMath3DProject(project));
    for (const example of examples) {
      const operations = await selectNumberFieldOperations(workspace, example.label);
      await operations.getByRole("button", { name: "Select Norm, trace and embeddings" }).click();
      await operations.getByRole("checkbox", { name: "Solve norm equation" }).check();
      await expect(operations.getByRole("checkbox", { name: "Real quadratic units" })).not.toBeChecked();
      await operations.getByLabel("Target norm m").fill(example.norm);
      await operations.getByRole("button", { name: "Run and save evidence" }).click();
      await expect(operations.getByTestId("cas-object-run-status")).toContainText("Saved Norm equation evidence",
        { timeout: 60_000 });
      await verify(workspace, example);
    }
    const raw = await workspace.page().evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!raw) throw new Error("Saved norm equation Project is missing.");
    const saved = core.parseMath3DProject(raw);
    expect(saved.algebraEvidence).toHaveLength(examples.length);
    for (const example of examples) {
      const evidence = saved.algebraEvidence.find((item: any) => item.request.target.objectId === example.field.id);
      expect(evidence.request.params.normEquation).toBe(example.norm);
      expect(evidence.result.normEquation.representatives).toHaveLength(example.families);
    }
    expect(worker.runs()).toBe(examples.length);
    await closeSurfaceApp(ctx); ctx = null;
    worker.disconnect();
    const reopened = await open(raw);
    for (const example of examples) {
      const operations = await selectNumberFieldOperations(reopened, example.label);
      await operations.getByRole("button", { name: "Inspect saved result" }).click();
      await verify(reopened, example);
    }
    expect(worker.runs()).toBe(examples.length);
  } finally { await closeSurfaceApp(ctx); await worker.close(); }
});
