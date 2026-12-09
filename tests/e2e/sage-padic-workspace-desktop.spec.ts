import { expect, test } from "@playwright/test";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState,
  type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

const core = require(resolve("packages/core/src/index.ts"));
const zp = require(resolve("renderer/src/features/sageLab/examples/sage-padic-zp-sage95.json"));
const qp = require(resolve("tests/fixtures/sage-padic-qp-sage95.json"));

test("Number Theory recovers Sage, saves a first p-adic study, and reopens Zp/Qp evidence", async () => {
  test.setTimeout(180_000);
  let online = false;
  let failRun = true;
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/health") { res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5",
      available: online, status: online ? "ok" : "test connection diagnostic",
      operations: online ? ["sage.numberTheory.padic"] : [] })); return; }
    let body = "";
    req.on("data", (chunk) => { body += String(chunk); });
    req.on("end", () => {
      const request = JSON.parse(body);
      if (failRun) {
        res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", operation: request.operation,
          success: false, latex: "", warnings: [], error: "Example run failed", result: {} }));
        return;
      }
      const fixture = request.params.domain === "Zp" ? zp : qp;
      res.end(JSON.stringify({ engine: "sagemath", engineVersion: "9.5", operation: request.operation,
        success: true, latex: "", warnings: [], result: { ...fixture,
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
    await expect(runtimeStatus).toHaveText("Docker Sage unavailable");
    await expect(padic.getByRole("button", { name: "Run and save p-adic study" })).toBeDisabled();
    await numberTheory.getByText("Diagnostics", { exact: true }).click();
    await expect(numberTheory.getByText("test connection diagnostic")).toBeVisible();
    await numberTheory.getByRole("button", { name: "Runtime setup" }).click();
    await expect(numberTheory.getByTestId("number_theory-runtime-view")).toBeVisible();
    await padic.getByRole("button", { name: "Create a number field" }).click();
    await expect(numberTheory.getByTestId("cas-new-structure-form").getByLabel("Type")).toHaveValue("number-field");
    await expect(numberTheory.getByRole("button", { name: "Create ℚ base" })).toBeEnabled();
    await numberTheory.getByRole("button", { name: "p-adic study", exact: true }).click();
    await padic.getByRole("button", { name: "Try an example" }).click();
    await expect(padic.getByTestId("padic-saved-result")).toContainText("precomputed with SageMath 9.5");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("38181");
    await expect(studies).toContainText("Run a study to save it here.");
    online = true;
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
    await expect(studies.getByRole("button", { name: "ℤ at p=7 · 3 + 4 · 6 digits · Hensel lift" })).toBeVisible();
    const inspector = numberTheory.getByRole("region", { name: "Number Theory Inspector" });
    await expect(inspector.getByText("SageMath 9.5 · docker")).toBeVisible();
    await expect(inspector.getByText("6 absolute · 5 relative")).toBeVisible();
    await inspector.getByText("Execution details", { exact: true }).click();
    await expect(inspector.getByText("Run ID", { exact: true })).toBeVisible();
    await padic.getByLabel("Domain").selectOption("Qp");
    await padic.getByLabel("Prime p").fill("5");
    await padic.getByLabel("Precision digits N").fill("8");
    await padic.getByLabel("Operand a").fill("1/5");
    await padic.getByLabel("Operand b").fill("-1/5");
    await padic.getByText("Optional simple-root Hensel lift").click();
    await padic.getByLabel("Polynomial coefficients, constant first").fill("");
    await padic.getByRole("button", { name: "Run and save p-adic study" }).click();
    await expect(padic.getByTestId("padic-run-status")).toContainText("Saved precision-explicit p-adic evidence");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("undetermined");
    await expect(padic.getByTestId("padic-saved-result")).toContainText("5^-1 + O(5^7)");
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
    await reopenedStudies.getByRole("button", { name: /ℤ at p=7/ }).click();
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("ℤₚ at p=7");
    await reopenedStudies.getByRole("button", { name: /ℚ at p=5/ }).click();
    await expect(reopened.getByTestId("padic-saved-result")).toContainText("ℚₚ at p=5");
    await expect(reopened.getByLabel("Operand a")).toHaveValue("1/5");
    await expect(reopened.getByLabel("Precision digits N")).toHaveValue("8");
    const imported = core.parseMath3DProject(await ctx.page.evaluate(() => localStorage.getItem("math3d.project.v1")));
    expect(imported.algebraObjects.map((item: { revisions: { kind: string }[] }) => item.revisions[0].kind).sort())
      .toEqual(["integer-ring", "rational-field"]);
    expect(imported.algebraEvidence).toHaveLength(2);
    const qpEvidence = imported.algebraEvidence.find((item: { request: { params: { domain: string } } }) =>
      item.request.params.domain === "Qp");
    expect(qpEvidence?.result.entries.sum.zeroStatus).toBe("undetermined");
    await ctx.page.getByRole("button", { name: "Switch project" }).click();
    await expect(ctx.page.getByTestId("project-explorer-panel")).toBeVisible();
  } finally { await closeSurfaceApp(ctx); await new Promise<void>((done) => server.close(() => done())); }
});
