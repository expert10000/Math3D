import { expect, test, type Locator } from "@playwright/test";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

const core = require(resolve("packages/core/src/index.ts"));

test("solves imaginary quadratic norms offline in the selected Project revision", async () => {
  test.setTimeout(300_000);
  const requests: string[] = [];
  const worker = createServer((request, response) => {
    requests.push(request.url ?? "");
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", available: false, operations: [], status: "Sage offline" }));
  });
  await new Promise<void>((done) => worker.listen(0, "127.0.0.1", done));
  const address = worker.address();
  if (!address || typeof address === "string") throw new Error("Offline worker stub did not bind.");
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    const surface = core.createSurfaceDocument({ stableKey: "imaginary-norm-plane", metadata: { title: "Test plane" },
      source: { representation: "parametric", domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false },
        v: { min: -1, max: 1, periodic: false } }, units: { length: "unitless" }, orientation: {}, parameters: {},
        branchPolicy: null, definition: { familyId: "imaginary-norm-plane", expressions: { x: "u", y: "v", z: "0" } } } });
    let project = core.createMath3DProject(core.createMixedWorkspaceDocument({
      entries: [{ module: "surface", checkpoint: surface, expected: surface.identity, replay: null }],
      activeDocumentIds: [surface.identity.id], results: [], artifacts: [], relations: [], committedSelection: null, constructions: [],
    }), { stableKey: "imaginary-norm-desktop", title: "Integral norm fixtures" });
    const q = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Q"),
      revision: 1, label: "Q", definition: { kind: "rational-field" } });
    project = core.upsertMath3DProjectAlgebraObject(project, q);
    for (const [index, definingPolynomial] of [["54", "-3", "1"], ["1", "0", "1"]].entries()) {
      const field = core.createAlgebraObjectRecord({ id: core.createProjectAlgebraObjectId(project.identity.id, "Norm field"),
        revision: index + 1, label: "Norm field", definition: { kind: "number-field",
          baseField: { objectId: q.id, revision: 1 }, definingPolynomial, generator: "b" } });
      project = core.upsertMath3DProjectAlgebraObject(project, field);
    }

    const open = async (raw: string) => {
      ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: `http://127.0.0.1:${address.port}` });
      await resetSurfaceAppState(ctx.page);
      await ctx.page.evaluate(({ id, title, raw }) => {
        localStorage.setItem("math3d.project.v1", raw);
        localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
        localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
          entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
      }, { id: project.identity.id, title: project.metadata.title, raw });
      await ctx.page.reload();
      await ctx.page.getByTestId("projects-toggle").click();
      await ctx.page.getByTestId(`project-open-saved-${project.identity.id}`).click();
      await ctx.page.getByTestId("workspace-nav-number_theory").click();
      const workspace = ctx.page.getByTestId("number-theory-workspace");
      await expect(workspace.getByTestId("number-theory-runtime-status")).toHaveText("Sage worker unavailable");
      await workspace.locator(".sage-structure-list").getByRole("button", { name: /^Norm field @2/ }).click();
      await workspace.getByTestId("cas-structure-dossier").getByLabel("Structure revision").selectOption("1");
      await workspace.getByRole("button", { name: "Operations", exact: true }).click();
      await expect(workspace.getByTestId("cas-object-runtime-status")).toContainText("docker");
      return workspace;
    };
    const solve = async (workspace: Locator, norm: string) => {
      await workspace.getByLabel("Target norm m", { exact: true }).fill(norm);
      await workspace.getByRole("button", { name: "Solve norm equation", exact: true }).click();
    };
    const verifyFour = async (workspace: Locator) => {
      await workspace.getByText("Solve integral norm (offline)", { exact: true }).click();
      const result = workspace.getByRole("region", { name: "Integral norm result" });
      await expect(result).toHaveCount(0);
      await solve(workspace, "39");
      await expect(result).toContainText("4 integral solutions for norm 39.");
      await expect(result).toContainText("b = 3ω");
      const solutions = result.getByRole("listitem");
      await expect(solutions).toHaveCount(4);
      expect((await solutions.allTextContents()).sort()).toEqual(["3 + 2ω", "-3 − 2ω", "-5 + 2ω", "5 − 2ω"].sort());
      return result;
    };

    const workspace = await open(core.serializeMath3DProject(project));
    const before = requests.length;
    const result = await verifyFour(workspace);
    for (const norm of ["3", "13", "-39"]) {
      await solve(workspace, norm);
      await expect(result).toContainText(`No integral solutions for norm ${norm}.`);
    }
    await solve(workspace, "0");
    await expect(result.getByRole("listitem")).toHaveText(["0"]);
    await workspace.getByTestId("cas-structure-dossier").getByLabel("Structure revision").selectOption("2");
    await expect(result).toHaveCount(0);
    await workspace.getByText("Solve integral norm (offline)", { exact: true }).click();
    await solve(workspace, "1");
    await expect(result).toContainText("4 integral solutions for norm 1.");
    await expect(result).toContainText("b = ω");
    expect(requests).toHaveLength(before);

    const raw = await workspace.page().evaluate(() => localStorage.getItem("math3d.project.v1"));
    if (!raw) throw new Error("The selected norm Project is missing.");
    expect(core.parseMath3DProject(raw).algebraEvidence ?? []).toHaveLength(0);
    await closeSurfaceApp(ctx); ctx = null;
    const reopened = await open(raw);
    const beforeReopen = requests.length;
    await verifyFour(reopened);
    expect(requests).toHaveLength(beforeReopen);
    expect(requests.every((path) => path === "/health")).toBe(true);
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => worker.close(() => done())); }
});
