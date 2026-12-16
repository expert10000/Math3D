import { expect, test, type Locator } from "@playwright/test";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

const core = require(resolve("packages/core/src/index.ts"));
const fixtures: Record<string, Record<string, unknown>> = {
  "3": require(resolve("tests/fixtures/sage-local-x2minus5-p3-sage95.json")),
  "5": require(resolve("tests/fixtures/sage-local-x2minus5-p5-sage95.json")),
  "11": require(resolve("tests/fixtures/sage-local-x2minus5-p11-sage95.json")),
};

test("Number Theory groups quadratic prime branches into ideal classes offline after reopen", async () => {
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
    let project = core.createMath3DProject(workspace, { stableKey: "ideal-classes", title: "Ideal classes" });
    const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
      label: "Q", revision: 1, definition: { kind: "rational-field" } });
    project = core.upsertMath3DProjectAlgebraObject(project, q);
    const [small, large] = [
      { label: "Scaled field of discriminant -23", polynomial: ["54", "-3", "1"] },
      { label: "Field of discriminant -971", polynomial: ["243", "-1", "1"] },
    ].map(({ label, polynomial }) => {
      const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, label),
        label, revision: 1, definition: { kind: "number-field", generator: "a",
          baseField: { objectId: q.id, revision: 1 }, definingPolynomial: polynomial } });
      project = core.upsertMath3DProjectAlgebraObject(project, field);
      return field;
    });
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` }, undefined, 90_000);
    await resetSurfaceAppState(ctx.page);
    const raw = core.serializeMath3DProject(project);
    await ctx.page.evaluate(({ id, title, raw }) => {
      localStorage.setItem("math3d.project.v1", raw);
      localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
      localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
        entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
    }, { id: project.identity.id, title: project.metadata.title, raw });
    const reopen = async () => {
      await ctx!.page.reload();
      await ctx!.page.getByTestId("workspace-nav-number_theory").click();
      const numberTheory = ctx!.page.getByTestId("number-theory-workspace");
      await expect(numberTheory.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
      await numberTheory.getByRole("button", { name: "Local extensions", exact: true }).click();
      return numberTheory.getByTestId("number-theory-local-extensions");
    };
    const verifySmall = async (local: Locator) => {
      await local.getByLabel("Saved quadratic field").selectOption(small.id);
      await local.getByRole("button", { name: "Ideal classes", exact: true }).click();
      const panel = local.getByRole("region", { name: "Imaginary quadratic ideal classes" });
      await expect(panel).toContainText(`${small.label}@1`);
      await expect(panel).toContainText("Field class number 3");
      const table = panel.getByRole("table", { name: "Reduced ideal classes" });
      const negative = table.getByRole("row", { name: /^\(2, -1, 3\)/ });
      const positive = table.getByRole("row", { name: /^\(2, 1, 3\)/ });
      await expect(negative).toContainText("(3, 0)");
      await expect(negative).toContainText("(13, 9)");
      await expect(positive).toContainText("(3, 1)");
      await expect(positive).toContainText("(13, 5)");
      return table.locator("tbody").innerText();
    };
    const local = await reopen();
    const before = await verifySmall(local);
    await local.getByLabel("Saved quadratic field").selectOption(large.id);
    await expect(local.getByRole("region", { name: "Imaginary quadratic ideal classes" })).toHaveCount(0);
    await local.getByRole("button", { name: "Ideal classes", exact: true }).click();
    const largePanel = local.getByRole("region", { name: "Imaginary quadratic ideal classes" });
    await expect(largePanel).toContainText("Field class number 15");
    await expect(largePanel).toContainText("12 of 15 represented");
    await expect(largePanel.getByText("No degree-one branch from 3 to 31.", { exact: true })).toHaveCount(3);
    expect(await verifySmall(await reopen())).toBe(before);
    expect(runs).toBe(0);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => server.close(() => done())); }
});

test("SAGE-G03 previews splitting offline, saves local models and reopens matching studies", async () => {
  test.setTimeout(300_000);
  let online = false;
  let calls = 0;
  const computedPrimes: number[] = [];
  const server = createServer((req, res) => {
    calls += 1;
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/health") { res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5",
      available: online, status: online ? "ok" : "Sage offline",
      operations: online ? ["sage.numberField.localExtensions", "sage.numberField.primeDecomposition"] : [] })); return; }
    let body = "";
    req.on("data", (chunk) => { body += String(chunk); });
    req.on("end", () => {
      const request = JSON.parse(body);
      computedPrimes.push(request.params.prime);
      const fixture = fixtures[String(request.params.prime)];
      const record = request.params.field.objects.at(-1);
      res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", operation: request.operation,
        success: true, latex: "", warnings: [], result: { ...fixture,
          target: request.params.field.target, targetHash: record.contentHash } }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Sage mock did not bind.");
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const surface = core.createSurfaceDocument({ stableKey: "sage-g03-surface", metadata: { title: "Project Surface" }, source: {
      representation: "parametric", domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false },
        v: { min: -1, max: 1, periodic: false } }, units: { length: "unitless" }, orientation: {},
      parameters: {}, branchPolicy: null,
      definition: { familyId: "sage-g03-plane", expressions: { x: "u", y: "v", z: "0" } },
    } });
    const workspace = core.createMixedWorkspaceDocument({ entries: [{ module: "surface", checkpoint: surface,
      expected: surface.identity, replay: null }], activeDocumentIds: [surface.identity.id], results: [],
      artifacts: [], relations: [], committedSelection: null, constructions: [] });
    let project = core.createMath3DProject(workspace, { stableKey: "sage-g03-desktop", title: "Local fields" });
    const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
      revision: 1, label: "Q", definition: { kind: "rational-field" } });
    project = core.upsertMath3DProjectAlgebraObject(project, q);
    const k = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "K"),
      revision: 1, label: "K", definition: { kind: "number-field",
        baseField: { objectId: q.id, revision: 1 }, definingPolynomial: ["-5", "0", "1"], generator: "a" } });
    project = core.upsertMath3DProjectAlgebraObject(project, k);
    const l = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "L"),
      revision: 1, label: "L", definition: { kind: "number-field",
        baseField: { objectId: q.id, revision: 1 }, definingPolynomial: ["-13", "0", "1"], generator: "b" } });
    project = core.upsertMath3DProjectAlgebraObject(project, l);
    const imaginary = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Imaginary"),
      revision: 1, label: "Scaled imaginary field", definition: { kind: "number-field",
        baseField: { objectId: q.id, revision: 1 }, definingPolynomial: ["45", "0", "1"], generator: "b" } });
    project = core.upsertMath3DProjectAlgebraObject(project, imaginary);
    const powerFields = [
      { label: "Scaled field of discriminant -23", polynomial: ["54", "-3", "1"], exponent: 3, norm: 27,
        witnesses: [/(-3 \+ 2ω|3 − 2ω)/, /(1 \+ 2ω|-1 − 2ω)/] },
      { label: "Field of discriminant -71", polynomial: ["18", "-1", "1"], exponent: 7, norm: 2187,
        witnesses: [/(45 \+ 2ω|-45 − 2ω)/, /(47 − 2ω|-47 \+ 2ω)/] },
    ].map((example) => {
      const field = core.createAlgebraObjectRecord({
        id: core.createProjectAlgebraObjectId(project.identity.id, example.label), revision: 1, label: example.label,
        definition: { kind: "number-field", baseField: { objectId: q.id, revision: 1 },
          definingPolynomial: example.polynomial, generator: "c" },
      });
      project = core.upsertMath3DProjectAlgebraObject(project, field);
      return { ...example, field };
    });
    const checkPrimeIdeals = async (local: Locator) => {
      await local.getByLabel("Saved quadratic field").selectOption(imaginary.id);
      await expect(local).toContainText("Pinned field: Scaled imaginary field@1");
      const before = calls;
      const detail = local.getByRole("region", { name: "Prime ideal inspection" });
      await local.getByRole("button", { name: "Inspect prime ideals for p=3", exact: true }).click();
      await expect(detail).toBeFocused();
      await expect(detail).toContainText("b = 3ω");
      await expect(detail.getByTestId("prime-ideal-summary")).toHaveText([
        "(3, ω − 1) · Nonprincipal · Ideal norm 3",
        "(3, ω − 2) · Nonprincipal · Ideal norm 3",
      ]);
      await local.getByRole("button", { name: "Inspect prime ideals for p=29", exact: true }).click();
      await expect(detail.getByTestId("prime-ideal-summary")).toHaveText([
        "(29, ω − 13) · Principal · Generator 3 + 2ω · Ideal norm 29",
        "(29, ω − 16) · Principal · Generator -3 + 2ω · Ideal norm 29",
      ]);
      expect(calls).toBe(before);
    };
    const checkPrincipalPowers = async (local: Locator) => {
      for (const { field, label, exponent, norm, witnesses } of powerFields) {
        await local.getByLabel("Saved quadratic field").selectOption(field.id);
        await expect(local).toContainText(`Pinned field: ${label}@1`);
        const before = calls;
        const detail = local.getByRole("region", { name: "Prime ideal inspection" });
        await local.getByRole("button", { name: "Inspect prime ideals for p=3", exact: true }).click();
        if (exponent === 3) await expect(detail).toContainText("c = 3ω");
        for (const [residue, witness] of witnesses.entries()) {
          const branch = detail.getByRole("listitem").filter({ hasText: `(3, ω − ${residue})` });
          await expect(branch.getByTestId("prime-ideal-summary")).toContainText("Nonprincipal");
          await branch.getByRole("button", { name: /Find first principal power/ }).click();
          const result = branch.getByRole("status");
          await expect(result).toContainText(`Least exponent k = ${exponent}`);
          await expect(result).toContainText(`Norm ${norm}`);
          await expect(result).toContainText(witness);
          await expect(detail.getByRole("status")).toHaveCount(1);
        }
        expect(calls).toBe(before);
      }
    };
    const checkIdealClasses = async (local: Locator) => {
      const [scaled, other] = powerFields;
      await local.getByLabel("Saved quadratic field").selectOption(scaled.field.id);
      await expect(local).toContainText(`Pinned field: ${scaled.label}@1`);
      const before = calls;
      const detail = local.getByRole("region", { name: "Prime ideal inspection" });
      await local.getByRole("button", { name: "Inspect prime ideals for p=3", exact: true }).click();
      await expect(detail).toContainText("c = 3ω");
      const useReference = detail.getByRole("button", { name: "Use (3, ω − 0) as class comparison reference", exact: true });
      await useReference.click();
      await expect(useReference).toHaveAttribute("aria-pressed", "true");
      await expect(detail.getByRole("button", { name: /Compare .* with reference/ })).toHaveCount(0);

      await local.getByRole("button", { name: "Inspect prime ideals for p=13", exact: true }).click();
      await expect(detail).toContainText("Class comparison reference P = (3, ω − 0)");
      const equivalent = detail.getByRole("listitem").filter({ hasText: "(13, ω − 9)" });
      const distinct = detail.getByRole("listitem").filter({ hasText: "(13, ω − 5)" });
      await equivalent.getByRole("button", { name: /Compare .* with reference/ }).click();
      await expect(equivalent.getByRole("status")).toContainText("Same ideal class · P = (α)Q");
      await expect(equivalent.getByRole("status")).toContainText(/(3 \+ 2ω|-3 − 2ω)\)\/13/);
      await expect(equivalent.getByRole("status")).toContainText("Norm 3/13");
      await distinct.getByRole("button", { name: /Compare .* with reference/ }).click();
      await expect(distinct.getByRole("status")).toHaveText("Distinct ideal classes");
      await expect(equivalent.getByRole("status")).toHaveCount(0);
      expect(calls).toBe(before);

      await local.getByLabel("Saved quadratic field").selectOption(other.field.id);
      await local.getByRole("button", { name: "Inspect prime ideals for p=3", exact: true }).click();
      await expect(detail.getByRole("button", { name: /Compare .* with reference/ })).toHaveCount(0);
      await expect(detail).not.toContainText("Class comparison reference");
    };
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
    const workspacePanel = ctx.page.getByTestId("number-theory-workspace");
    const presets = workspacePanel.getByRole("region", { name: "Analysis presets" });
    const valuationPreset = presets.getByRole("button", { name: "Valuation and integrality" });
    const splitPreset = presets.getByRole("button", { name: "Split branch evaluation" });
    await workspacePanel.locator(".sage-structure-list").getByRole("button", { name: /^K @1/ }).click();
    await expect(valuationPreset).toBeDisabled();
    await expect(splitPreset).toBeDisabled();
    await expect(splitPreset).toHaveAccessibleDescription("Save a split local model for this field revision.");
    const local = ctx.page.getByTestId("number-theory-local-extensions");
    const runtime = ctx.page.getByTestId("number-theory-runtime-status");
    await expect(runtime).toHaveText("Sage worker unavailable");
    const callsBeforePreview = calls;
    await ctx.page.getByRole("button", { name: "Local extensions", exact: true }).click();
    await expect(local).toContainText("Pinned field: K@1");
    const table = local.getByRole("table", { name: "Quadratic prime splitting" });
    await expect(table.getByRole("row")).toHaveCount(12);
    const primeTwo = table.getByRole("row", { name: /^2 / });
    await expect(primeTwo.getByRole("cell", { name: "inert", exact: true })).toBeVisible();
    await expect(primeTwo.getByRole("button", { name: "Use prime 2", exact: true })).toBeVisible();
    for (const [prime, splitting, degrees] of [[3, "inert", "(1, 2)"], [5, "ramified", "(2, 1)"],
      [11, "split", "(1, 1), (1, 1)"]] as const) {
      const row = table.getByRole("row", { name: new RegExp(`^${prime} `) });
      await expect(row.getByRole("cell", { name: splitting, exact: true })).toBeVisible();
      await expect(row.getByRole("cell", { name: degrees, exact: true })).toBeVisible();
    }
    await table.getByRole("button", { name: "Use prime 11", exact: true }).click();
    await expect(local.getByLabel("Rational prime p")).toHaveValue("11");
    await expect(local.getByRole("button", { name: "Run and save local extensions" })).toBeDisabled();
    expect(calls).toBe(callsBeforePreview);
    expect(computedPrimes).toEqual([]);
    await checkPrimeIdeals(local);
    await checkPrincipalPowers(local);
    await checkIdealClasses(local);
    await local.getByLabel("Saved quadratic field").selectOption(k.id);
    await expect(local.getByRole("region", { name: "Prime ideal inspection" })).toHaveCount(0);

    online = true;
    await ctx.page.getByTestId("number-theory-workspace").getByRole("button", { name: "Retry", exact: true }).click();
    await expect(runtime).toContainText("ready");
    for (const [prime, splitting, ramification] of [["3", "inert", "e=1"],
      ["5", "ramified", "e=2"], ["11", "split", "e=1"]] as const) {
      await table.getByRole("button", { name: `Use prime ${prime}`, exact: true }).click();
      await expect(local.getByLabel("Rational prime p")).toHaveValue(prime);
      await local.getByRole("button", { name: "Run and save local extensions" }).click();
      await expect(local.getByTestId("local-extension-run-status")).toContainText("Saved local-extension evidence");
      await expect(local.getByTestId("local-extension-saved-result")).toContainText(splitting);
      await expect(local.getByTestId("local-extension-saved-result")).toContainText(ramification);
      await expect(table.getByRole("button", { name: `Open saved study for prime ${prime}`, exact: true })).toBeVisible();
    }
    expect(computedPrimes).toEqual([3, 5, 11]);
    await expect(local.getByTestId("local-extension-saved-result")).toContainText("Prime ideal P2");
    await expect(local.getByTestId("local-extension-saved-result")).toContainText("Generator root");
    await valuationPreset.click();
    await expect(valuationPreset).toHaveAttribute("aria-pressed", "true");
    const operations = workspacePanel.getByTestId("cas-object-operations");
    await expect(operations.getByLabel("Rational prime p (2–97)")).toHaveValue("11");
    await expect(operations.getByRole("checkbox", { name: "Check a field element" })).toBeChecked();
    await expect(operations.getByRole("button", { name: "Run and save evidence" })).toBeEnabled();
    await expect(operations).toContainText("Saved evidence for this structure (3)");
    expect(computedPrimes).toEqual([3, 5, 11]);
    await splitPreset.click();
    await expect(splitPreset).toHaveAttribute("aria-pressed", "true");
    await expect(valuationPreset).toHaveAttribute("aria-pressed", "false");
    await expect(local.getByRole("region", { name: "Evaluate field element" })).toBeFocused();
    await expect(local.getByLabel("Saved quadratic field")).toHaveValue(k.id);
    await expect(local.getByTestId("local-extension-saved-result")).toContainText("K@1 at p=11");
    const exported = await ctx.page.evaluate((id) => localStorage.getItem(`math3d.project.v1.payload.${id}`), project.identity.id);
    if (!exported) throw new Error("Saved Project bytes are missing.");
    expect(core.parseMath3DProject(exported).algebraEvidence).toHaveLength(3);
    await ctx.app.close();
    online = false;
    ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
    await resetSurfaceAppState(ctx.page);
    await install(exported);
    const reopenedPanel = ctx.page.getByTestId("number-theory-workspace");
    const reopenedSplitPreset = reopenedPanel.getByRole("button", { name: "Split branch evaluation" });
    await reopenedPanel.locator(".sage-structure-list").getByRole("button", { name: /^K @1/ }).click();
    const reopened = ctx.page.getByTestId("number-theory-local-extensions");
    await expect(ctx.page.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
    const callsBeforeReopen = calls;
    await ctx.page.getByRole("button", { name: "Local extensions", exact: true }).click();
    const reopenedTable = reopened.getByRole("table", { name: "Quadratic prime splitting" });
    const imported = core.parseMath3DProject(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    const splitStudy = imported.algebraEvidence.find((item: { request: { params: { prime: number } } }) =>
      item.request.params.prime === 11);
    if (!splitStudy) throw new Error("The split p=11 study is missing after import.");
    await reopened.getByLabel("ℚₚ precision digits").fill("9");
    await expect(reopenedTable.getByRole("button", { name: "Use prime 11", exact: true })).toBeVisible();
    await reopened.getByLabel("ℚₚ precision digits").fill("8");
    await reopenedTable.getByRole("button", { name: "Open saved study for prime 11", exact: true }).click();
    await reopenedSplitPreset.click();
    await expect(reopenedSplitPreset).toHaveAttribute("aria-pressed", "true");
    await expect(reopened.getByLabel("Rational prime p")).toHaveValue("11");
    await expect(reopened.getByTestId("local-extension-saved-result")).toContainText("split");
    await expect(reopened.getByTestId("local-extension-saved-result")).toContainText("Prime ideal P2");
    const evaluation = reopened.getByRole("region", { name: "Evaluate field element" });
    await evaluation.getByLabel("Constant coefficient u").fill("-4");
    await evaluation.getByLabel("Denominator d").fill("11");
    await evaluation.getByRole("button", { name: "Evaluate in both branches" }).click();
    const projections = evaluation.getByRole("table", { name: "Split branch evaluations" });
    await expect(projections.getByRole("row", { name: /^P1 / })).toContainText("15110110 + O(11^7)");
    await expect(projections.getByRole("row", { name: /^P2 / })).toContainText("48147663/11 + O(11^7)");
    await expect(projections.getByRole("row", { name: /^P2 / })).toContainText("v11 = -1");
    await reopenedTable.getByRole("button", { name: "Open saved study for prime 5", exact: true }).click();
    await evaluation.getByLabel("Denominator d").fill("5");
    await evaluation.getByRole("button", { name: "Evaluate in ramified field" }).click();
    const ramifiedEvaluation = evaluation.getByRole("region", { name: "Ramified element evaluation" });
    await expect(ramifiedEvaluation.locator("dd")).toHaveText(["0", "1/5", "-1", "Nonintegral"]);
    expect(imported.algebraObjects.find((entry: { id: string }) => entry.id === k.id).revisions[0]).toEqual(k);
    expect(imported.algebraEvidence).toHaveLength(3);
    expect(imported.algebraEvidence.map((item: { result: { splitting: string } }) => item.result.splitting).sort())
      .toEqual(["inert", "ramified", "split"].sort());
    const afterEvaluation = core.parseMath3DProject(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    expect(afterEvaluation.algebraEvidence).toEqual(imported.algebraEvidence);
    expect(calls).toBe(callsBeforeReopen);
    await reopened.getByLabel("Saved quadratic field").selectOption(l.id);
    await expect(reopened).toContainText("Pinned field: L@1");
    await expect(reopenedSplitPreset).toBeDisabled();
    await expect(evaluation).toHaveCount(0);
    await checkPrimeIdeals(reopened);
    await checkPrincipalPowers(reopened);
    await checkIdealClasses(reopened);
    const afterInspection = core.parseMath3DProject(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    expect(afterInspection.algebraEvidence).toEqual(imported.algebraEvidence);

    const revised = core.createAlgebraObjectRecord({ id: k.id, revision: 2, label: "K", definition: {
      ...k.definition, definingPolynomial: ["-45", "0", "1"],
    } });
    await install(core.serializeMath3DProject(core.upsertMath3DProjectAlgebraObject(imported, revised)));
    await reopenedPanel.locator(".sage-structure-list").getByRole("button", { name: /^K @2/ }).click();
    await expect(reopenedSplitPreset).toBeDisabled();
    await expect(reopenedSplitPreset).toHaveAttribute("aria-pressed", "false");
    await ctx.page.getByRole("button", { name: "Local extensions", exact: true }).click();
    await expect(reopened).toContainText("Pinned field: K@2");
    const indexed = reopenedTable.getByRole("row", { name: /^3 / });
    await expect(indexed).toContainText("inert");
    await expect(indexed).toContainText("Uses a squarefree generator");
    await expect(indexed.getByRole("button", { name: "Use prime 3", exact: true })).toBeVisible();
    await expect(reopenedTable.getByRole("button", { name: "Use prime 11", exact: true })).toBeVisible();
    expect(computedPrimes).toEqual([3, 5, 11]);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => server.close(() => done())); }
});
