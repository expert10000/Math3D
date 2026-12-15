import { expect, test } from "@playwright/test";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "../e2e/helpers/surfaceAppHarness";

const core: typeof import("@math3d/core") = require(resolve("packages/core/src/index.ts"));
const serviceUrl = process.env.MATH3D_SAGE_SERVICE_URL ?? "http://127.0.0.1:8767";

test("CAS matrix explorer sends the same exact matrix to Smith and Hermite forms", async () => {
  expect((await fetch(`${serviceUrl}/health`)).ok).toBe(true);
  const surface = core.createSurfaceDocument({ stableKey: "matrix-explorer-plane", metadata: { title: "Plane" },
    source: { representation: "parametric", domain: { kind: "parameter", u: { min: -1, max: 1, periodic: false },
      v: { min: -1, max: 1, periodic: false } }, units: { length: "unitless" }, orientation: {}, parameters: {},
      branchPolicy: null, definition: { familyId: "matrix-explorer-plane", expressions: { x: "u", y: "v", z: "0" } } } });
  const workspace = core.createMixedWorkspaceDocument({ entries: [{ module: "surface", checkpoint: surface,
    expected: surface.identity, replay: null }], activeDocumentIds: [surface.identity.id], results: [],
    artifacts: [], relations: [], committedSelection: null, constructions: [] });
  const project = core.createMath3DProject(workspace, { stableKey: "matrix-explorer-desktop", title: "Matrix study" });
  const ctx = await launchSurfaceApp({ MATH3D_SAGE_SERVICE_URL: serviceUrl });
  try {
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.evaluate(({ id, title, raw }) => {
      localStorage.setItem("math3d.project.v1", raw);
      localStorage.setItem(`math3d.project.v1.payload.${id}`, raw);
      localStorage.setItem("math3d.project-library.v1", JSON.stringify({ format: "math3d.project-library", version: 1,
        entries: [{ id, title, tags: [], favorite: false, savedAt: Date.now(), viewedAt: Date.now() }] }));
    }, { id: project.identity.id, title: project.metadata.title, raw: core.serializeMath3DProject(project) });
    await page.reload();
    await page.getByTestId("projects-toggle").click();
    await page.getByTestId(`project-open-saved-${project.identity.id}`).click();
    await page.getByTestId("workspace-nav-cas").click();
    const explorer = page.getByTestId("cas-matrix-explorer");
    await explorer.getByText("p-adic Matrix Explorer", { exact: true }).click();
    await explorer.getByLabel("Columns").selectOption("3");
    const analysis = explorer.getByTestId("cas-matrix-analysis");
    await expect(analysis.locator("dd")).toHaveText(["2 × 3", "2", "Square matrices only", "Square matrices only", "1"]);
    await explorer.getByText("Paste matrix", { exact: true }).click();
    await explorer.getByLabel("Tab- or comma-separated rows").fill("1\t1\n1\t6");
    await explorer.getByRole("button", { name: "Use pasted matrix" }).click();
    await expect(analysis.locator("dd")).toHaveText(["2 × 2", "2", "5", "1", "1"]);
    await explorer.getByRole("button", { name: "Save ℤ and open Smith and Hermite forms" }).click();
    const controls = page.getByTestId("cas-object-run-controls");
    await expect(controls.getByLabel(/Matrix: comma separated rows/)).toHaveValue("1, 1\n1, 6");
    await controls.getByRole("button", { name: "Run and save evidence" }).click({ timeout: 45_000 });
    const projectEvidence = async () => core.parseMath3DProject(await page.evaluate((id) =>
      localStorage.getItem(`math3d.project.v1.payload.${id}`)!, project.identity.id)).algebraEvidence ?? [];
    await expect.poll(async () => (await projectEvidence()).length, { timeout: 45_000 }).toBe(1);
    const [saved] = await projectEvidence();
    expect(saved.request.operation).toBe("sage.matrix.integer_forms");
    expect(saved.result).toMatchObject({ sourceMatrix: [["1", "1"], ["1", "6"]],
      smith: { diagonal: ["1", "5"] }, cokernel: { freeRank: 0, torsionOrders: ["5"] } });
  } finally { await closeSurfaceApp(ctx); }
});
