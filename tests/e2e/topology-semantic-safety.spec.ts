import { expect, test } from "@playwright/test";
import { cupProductTorus, cupProductWedge } from "../fixtures/topology-v1/simplicialCupProductFixtures";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test.describe("Topology semantic safety", () => {
  test("analyzes read-only Mesh and scoped Geometry handoffs with visible fidelity", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);

      await ctx.page.getByTestId("workspace-nav-mesh").click();
      await expect(ctx.page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed", "true");
      await ctx.page.getByTestId("workspace-nav-topology").click();
      const panel = ctx.page.getByTestId("topology-interoperability-panel");
      await expect(panel).toBeVisible();
      await panel.getByTestId("topology-analyze-current-mesh").click();
      await expect(panel.getByTestId("topology-adapter-result")).toContainText(/Mesh · (ACCEPTED|UNSUPPORTED) · read-only/);
      await expect(panel.getByTestId("topology-adapter-result")).toContainText("exact-incidence");
      const capturedStatus = panel.getByTestId("topology-mesh-snapshot-status");
      if (await capturedStatus.count()) {
        await expect(capturedStatus).toContainText("CURRENT · result current");
        await expect(capturedStatus).toContainText("Snapshot hash: fnv1a32:");
        await expect(capturedStatus).toContainText(/Snapshot mesh elements.*\d+ vertices · \d+ edges · \d+ triangles/);
      } else {
        await expect(panel.getByTestId("topology-adapter-result")).toContainText("UNSUPPORTED");
        await expect(panel.getByTestId("topology-adapter-result")).toContainText("adapter/exact-analysis-budget");
      }
      const cellSelector = panel.getByTestId("topology-mesh-snapshot-cell");
      if (await cellSelector.count()) {
        await cellSelector.selectOption({ index: 1 });
      }
      const meshLocate = panel.getByTestId("topology-locate-source-face");
      if (await meshLocate.count()) {
        await meshLocate.click();
        await expect(ctx.page.getByTestId("workspace-nav-mesh")).toHaveAttribute("aria-pressed", "true");
        await ctx.page.getByTestId("workspace-nav-topology").click();
        await expect(ctx.page.getByTestId("topology-mesh-snapshot-status")).toContainText("CURRENT · result current");
      }

      await ctx.page.getByTestId("workspace-nav-geometry").click();
      await expect(ctx.page.getByTestId("workspace-nav-geometry")).toHaveAttribute("aria-pressed", "true");
      await ctx.page.getByTestId("workspace-nav-topology").click();
      await expect(panel.getByTestId("topology-analyze-current-geometry")).toBeEnabled();
      await panel.getByTestId("topology-analyze-current-geometry").click();
      await expect(panel.getByTestId("topology-adapter-result")).toContainText(/Geometry · (ACCEPTED|UNSUPPORTED) · read-only/);
      await expect(panel.getByTestId("topology-adapter-result")).toContainText("selected Geometry display tessellation");
      await expect(panel.getByTestId("topology-adapter-result")).toContainText("tessellated-approximation");
      const geometryLocate = panel.getByTestId("topology-locate-source-face");
      if (await geometryLocate.count()) {
        await geometryLocate.click();
        await expect(ctx.page.getByTestId("workspace-nav-geometry")).toHaveAttribute("aria-pressed", "true");
      }
    } finally {
      await closeSurfaceApp(ctx);
    }
  });

  test("labels realization authority and separates formal counts from display geometry", async () => {
    let ctx: LaunchedSurfaceApp | null = null;
    try {
      ctx = await launchSurfaceApp();
      await resetSurfaceAppState(ctx.page);
      await ctx.page.getByTestId("workspace-nav-topology").click();
      await expect(ctx.page.getByRole("heading", { name: "Topology Module" })).toBeVisible();
      await expect(ctx.page.getByTestId("topology-document-persistence")).toContainText("v3 stores the shared TopologyDocument");
      await expect(ctx.page.getByTestId("topology-document-audit")).toContainText("v3 ready");

      await expect(ctx.page.getByTestId("topology-count-source")).toContainText("Source diagram cells");
      await expect(ctx.page.getByTestId("topology-count-refinement")).toContainText("Construction refinement cells (intermediate)");
      await expect(ctx.page.getByTestId("topology-count-canonical")).toContainText("Canonical quotient cells");
      await expect(ctx.page.getByTestId("topology-count-display")).toContainText("Display geometry (visualization, not canonical cells)");
      await expect(ctx.page.getByTestId("topology-source-provenance")).toContainText("Authoritative source: fundamental-diagram");
      await expect(ctx.page.getByTestId("topology-source-provenance")).toContainText("Source revision: fnv1a32:");
      await expect(ctx.page.getByTestId("topology-canonical-provenance")).toContainText("Derived canonical 2-complex: schema v1");
      await expect(ctx.page.getByTestId("topology-canonical-euler")).toContainText("Canonical Euler characteristic");
      await expect(ctx.page.getByTestId("topology-computed-components")).toContainText("Computed connected components");
      await expect(ctx.page.getByTestId("topology-recognized-boundary")).toContainText("Recognized boundary hint");
      await expect(ctx.page.getByTestId("topology-formal-classification")).toContainText("withheld");
      await expect(ctx.page.getByTestId("topology-structural-validation-status")).toContainText("certified-within-model");
      await expect(ctx.page.getByTestId("topology-homology-status")).toContainText("exact");

      await ctx.page.getByRole("button", { name: "Complex View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-complex-view")).toBeVisible();
      await expect(ctx.page.getByTestId("topology-structural-validation-summary")).toContainText("Canonical finite 2-complex structural validation");
      await expect(ctx.page.getByTestId("topology-complex-vertices")).toContainText("0-cells / vertices");
      await expect(ctx.page.getByTestId("topology-complex-edges")).toContainText("1-cells / oriented edges");
      await expect(ctx.page.getByTestId("topology-complex-faces")).toContainText("2-cells / attachments");
      await ctx.page.getByTestId("topology-complex-faces").locator('[data-testid^="topology-complex-cell-2-"]').first().click();
      await expect(ctx.page.getByTestId("topology-complex-selected-cell")).toContainText("source 2-cell");
      await expect(ctx.page.getByTestId("topology-complex-boundary-dimensions")).toContainText("Expected operator shapes");
      await expect(ctx.page.getByTestId("topology-cellular-boundary-operators")).toContainText("∂₁ : C₁ → C₀");
      await expect(ctx.page.getByTestId("topology-cellular-boundary-operators")).toContainText("∂₂ : C₂ → C₁");
      await expect(ctx.page.getByTestId("topology-chain-condition")).toContainText("∂₁∂₂ = 0: PASS");
      await expect(ctx.page.getByTestId("topology-homology-preview")).toContainText("Exact homology preview");
      await expect(ctx.page.getByTestId("topology-homology-z-h1")).toContainText("H1 ≅");
      await expect(ctx.page.getByTestId("topology-homology-z2-h1")).toContainText("dimension");
      await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-algebra-view")).toBeVisible();
      await expect(ctx.page.getByTestId("topology-algebra-provenance")).toContainText("Source structural hash:");
      await expect(ctx.page.getByTestId("topology-algebra-provenance")).toContainText("Canonical complex hash:");
      await expect(ctx.page.getByTestId("topology-algebra-provenance")).toContainText("Matrix artifact:");
      await expect(ctx.page.getByTestId("topology-algebra-provenance")).toContainText("exact incidences of the canonical finite complex");
      await expect(ctx.page.getByTestId("topology-algebra-provenance")).toContainText("not triangles from the displayed R³ realization");
      await expect(ctx.page.getByTestId("topology-integer-homology-status")).toContainText("NOT RUN");
      await expect(ctx.page.getByTestId("topology-run-integer-homology")).toBeEnabled();
      await expect(ctx.page.getByTestId("topology-local-z2-feedback")).toContainText("Local finite-field feedback");
      await expect(ctx.page.getByTestId("topology-local-z2-status")).toContainText("EXACT · coefficients Z/2Z");
      await expect(ctx.page.getByTestId("topology-local-z2-feedback")).toContainText("does not compute integral homology or torsion");
      await expect(ctx.page.getByTestId("topology-algebra-matrices")).toContainText("∂₁ : C₁ → C₀ over Z");
      await ctx.page.locator('[data-testid^="topology-algebra-matrix-boundary1-"]').first().click();
      await expect(ctx.page.getByTestId("topology-algebra-matrix-evidence")).toContainText("Atomic incidence contributions:");
      await expect(ctx.page.getByTestId("topology-algebra-matrix-evidence")).toContainText("Locate source");
      await expect(ctx.page.getByTestId("topology-algebra-groups")).toContainText("Homology over Z/2Z");
      await expect(ctx.page.getByTestId("topology-algebra-snf")).toContainText("SNF diagonals");
      await expect(ctx.page.getByTestId("topology-algebra-euler-check")).toContainText("Euler–homology consistency: PASS");
      await expect(ctx.page.getByTestId("topology-fundamental-group")).toContainText("Fundamental group π₁ presentation");
      await expect(ctx.page.getByTestId("topology-pi1-abelianization-check")).toContainText("PASS");

      await ctx.page.getByRole("button", { name: "Compare View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-comparison-outcome")).toContainText("DISTINGUISHED");
      await expect(ctx.page.getByTestId("topology-comparison-report")).toContainText("Matching computed invariants do not prove equivalence");
      await ctx.page.getByLabel("Source A").selectOption("torus_square");
      await ctx.page.getByLabel("Source B").selectOption("torus_square");
      await expect(ctx.page.getByTestId("topology-comparison-outcome")).toContainText("INCONCLUSIVE");
      await expect(ctx.page.getByTestId("topology-comparison-outcome")).toContainText("equivalence remains unproved");

      await ctx.page.getByTestId("topology-preset-card-projective_plane").click();
      await ctx.page.getByRole("button", { name: "Complex View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-homology-z-h1")).toContainText("Z/2Z");
      await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 1, 1");
      await expect(ctx.page.getByTestId("topology-surface-classification")).toContainText("ELIGIBLE");
      await expect(ctx.page.getByTestId("topology-surface-classification-label")).toContainText("Projective plane");
      await expect(ctx.page.getByTestId("topology-surface-check-connected")).toContainText("PASS");
      await expect(ctx.page.getByTestId("topology-surface-check-edge-links")).toContainText("PASS");
      await expect(ctx.page.getByTestId("topology-surface-check-vertex-links")).toContainText("PASS");
      await expect(ctx.page.getByTestId("topology-surface-check-boundary-circles")).toContainText("PASS");
      await expect(ctx.page.getByTestId("topology-surface-check-euler-characteristic")).toContainText("PASS");
      await expect(ctx.page.getByTestId("topology-surface-classification-provenance")).toContainText("finite-surface-classification@2");
      await expect(ctx.page.getByTestId("topology-surface-classification-provenance")).toContainText("source r");
      await expect(ctx.page.getByTestId("topology-certified-orientability")).toContainText("No");
      await ctx.page.getByRole("button", { name: "Realization View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-realization-authority")).toHaveAttribute("data-realization-kind", "immersed");
      await expect(ctx.page.getByTestId("topology-realization-authority")).toContainText("non-authoritative");
      await expect(ctx.page.getByTestId("topology-active-realization-kind")).toContainText("Immersed R³ model");

      await ctx.page.getByTestId("topology-preset-card-mobius_from_rectangle").click();
      await ctx.page.getByRole("button", { name: "Realization View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-story-formal-certificate")).toContainText("Möbius band");
      await expect(ctx.page.getByTestId("topology-story-formal-certificate")).toContainText("not from this R³ rendering or preset name");

      await ctx.page.getByTestId("topology-preset-card-dunce_cap").click();
      await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-surface-classification")).toContainText("WITHHELD");
      await expect(ctx.page.getByTestId("topology-surface-classification-label")).toContainText("No formal surface name");
      await expect(ctx.page.getByTestId("topology-surface-check-edge-links")).toContainText("WITHHELD");
      await expect(ctx.page.getByTestId("topology-surface-check-euler-characteristic")).toContainText("WITHHELD");
    } finally {
      await closeSurfaceApp(ctx);
    }
  });
});

test("checks user-chosen integral 1-chains and locates verified fillings in Algebra View", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    const apply = async (vertices: string, edges: string, faces: string) => {
      await finite.getByLabel("Finite source vertices", { exact: true }).fill(vertices);
      await finite.getByLabel("Finite source edges", { exact: true }).fill(edges);
      await finite.getByLabel("Finite source faces", { exact: true }).fill(faces);
      await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
    };
    const checker = page.getByRole("region", { name: "Check a 1-chain", exact: true });
    const addEdge = async (id: string) => {
      await checker.getByRole("combobox", { name: "Canonical edge", exact: true }).selectOption(id);
      await checker.getByRole("button", { name: "Add edge", exact: true }).click();
    };
    const coefficient = (id: string) => checker.getByLabel(`Coefficient for ${id}`, { exact: true });
    const check = () => checker.getByRole("button", { name: "Check chain", exact: true }).press("Enter");
    const verdict = checker.getByRole("status");
    const filling = checker.getByTestId("topology-one-chain-filling");
    const h1 = page.getByTestId("topology-algebra-z-h1").locator("strong").first();

    await apply("v", "a v v\nb v v", "f2: a a\nf3: b b b");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/6Z");
    await addEdge("qE0");
    await addEdge("qE1");
    await check();
    await expect(verdict).toContainText("order 6 in integral H₁");
    await expect(filling.getByRole("listitem")).toHaveText(["3 · qF0 · f2", "2 · qF1 · f3"]);
    await filling.getByRole("button", { name: "qF0 · f2", exact: true }).click();
    const inspected = page.getByTestId("topology-complex-selected-cell");
    await expect(inspected).toContainText("qF0");
    await expect(inspected).toContainText("f2");
    await view("Algebra View");
    await expect(verdict).toContainText("order 6");
    await coefficient("qE0").fill("6");
    await coefficient("qE1").fill("6");
    await check();
    await expect(verdict).toHaveText("The cycle bounds.");
    await expect(filling.getByRole("listitem")).toHaveText(["3 · qF0 · f2", "2 · qF1 · f3"]);

    await apply("v", "a v v", "");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z");
    await expect(verdict).toBeEmpty();
    await expect(coefficient("qE0")).toHaveCount(0);
    await addEdge("qE0");
    await check();
    await expect(verdict).toContainText("infinite order");
    await expect(checker.getByTestId("topology-one-chain-obstruction")).toContainText("evaluates to 1");
    await view("Diagram View");
    await page.getByTestId("topology-source-undo").click();
    await view("Algebra View");
    await expect(h1).toHaveText("H1(X; Z) ≅ Z/6Z");
    await expect(verdict).toBeEmpty();
    await expect(coefficient("qE0")).toHaveCount(0);

    await apply("v w", "a v w", "");
    await expect(h1).toHaveText("H1(X; Z) ≅ 0");
    await addEdge("qE0");
    await coefficient("qE0").fill("-2");
    await check();
    await expect(verdict).toHaveText("The chain is not a cycle.");
    await expect(checker.getByTestId("topology-one-chain-boundary").getByRole("listitem"))
      .toHaveText(["2 · qV0 · v", "-2 · qV1 · w"]);
  } finally { await closeSurfaceApp(ctx); }
});

test("applies Topology layer presets to the current realization without editing its source", async () => {
  const ctx = await launchSurfaceApp({ MATH3D_GPU_MODE: "software", MATH3D_SKIP_AUTOSAVE_RECOVERY: "1" });
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const presets = page.getByRole("region", { name: "Layer presets", exact: true });
    const boundary = presets.getByRole("button", { name: /^Boundary and skeleton/ });
    const identifications = presets.getByRole("button", { name: /^Linked identifications/ });
    const showBoundary = page.getByRole("checkbox", { name: "Show boundary loop", exact: true });
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const canonical = page.getByTestId("topology-canonical-provenance");

    await page.getByTestId("topology-preset-card-projective_plane").click();
    await view("Realization View");
    await page.getByRole("button", { name: "projected 2D", exact: true }).press("Enter", { timeout: 60_000 });
    const projected = page.getByTestId("topology-realization-projected");
    await expect(projected).toBeVisible();
    await expect(boundary).toBeDisabled();
    await expect(boundary).toHaveAttribute("aria-pressed", "false");
    await identifications.press("Enter");
    await expect(identifications).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("checkbox", { name: "Show identified edge arrows", exact: true })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Linked 2D + 3D", exact: true })).toBeChecked();

    const previousSourceHash = (await source.getAttribute("title"))!;
    await page.getByTestId("topology-preset-card-mobius_from_rectangle").click();
    await expect(source).not.toHaveAttribute("title", previousSourceHash);
    await page.getByRole("button", { name: "Realization View", exact: true }).press("Enter");
    await expect(projected).toBeVisible();
    await expect(boundary).toBeEnabled();
    const boundaryLoop = projected.locator('[data-topology-curve-id="mobius_boundary"]');
    const sourceHash = (await source.getAttribute("title"))!;
    const canonicalHash = (await canonical.getAttribute("title"))!;
    expect(sourceHash).toBeTruthy();
    expect(canonicalHash).toBeTruthy();
    await showBoundary.uncheck();
    await expect(boundaryLoop).toHaveCount(0);
    await expect(boundary).toHaveAttribute("aria-pressed", "false");
    await boundary.press("Enter");
    await expect(boundary).toHaveAttribute("aria-pressed", "true");
    await expect(showBoundary).toBeChecked();
    await expect(boundaryLoop).toBeVisible();
    await expect(source).toHaveAttribute("title", sourceHash);
    await expect(canonical).toHaveAttribute("title", canonicalHash);
    await showBoundary.uncheck();
    await expect(boundary).toHaveAttribute("aria-pressed", "false");
    await expect(boundaryLoop).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("computes exact homology relative to one or all certified surface boundary components", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const preset = (id: string) => page.getByTestId("topology-preset-card-" + id).click();
    const panel = page.getByRole("region", { name: "Relative homology", exact: true });
    const run = panel.getByRole("button", { name: "Analyze relative to boundary", exact: true });
    const results = panel.getByTestId("topology-boundary-relative-result");
    const group = (dimension: number) => results.getByTestId("topology-boundary-relative-h" + dimension);
    const showGroups = async (expected: string[]) => {
      await expect(results.locator("strong")).toHaveText(expected.map((value, dimension) => `H${dimension}(X, A; Z) ≅ ${value}`));
    };

    await preset("cylinder");
    await expect(page.getByTestId("topology-source-undo")).toBeDisabled();
    await expect(page.getByTestId("topology-source-redo")).toBeDisabled();
    await view("Algebra View");
    await expect(run).toBeEnabled();
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const canonical = page.getByTestId("topology-canonical-provenance");
    const sourceHash = (await source.getAttribute("title"))!;
    const canonicalHash = (await canonical.getAttribute("title"))!;
    await run.press("Enter");
    await showGroups(["0", "Z", "Z"]);
    await group(1).getByRole("button", { name: "1 · qE1", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("1-cell qE1");
    await view("Algebra View");
    await showGroups(["0", "Z", "Z"]);

    await panel.getByRole("combobox", { name: "Relative to", exact: true }).selectOption({ label: "Boundary component 1" });
    await expect(panel).toContainText("Edges in A: qE0.");
    await expect(results).toHaveCount(0);
    await run.click();
    await showGroups(["0", "0", "0"]);
    await expect(source).toHaveAttribute("title", sourceHash);
    await expect(canonical).toHaveAttribute("title", canonicalHash);
    await view("Diagram View");
    await expect(page.getByTestId("topology-source-undo")).toBeDisabled();
    await expect(page.getByTestId("topology-source-redo")).toBeDisabled();

    await view("Visual Cell Authoring");
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    await tool("Place vertex").click();
    await author.getByLabel("Cell vertex X", { exact: true }).fill("0.25");
    await author.getByLabel("Cell vertex Y", { exact: true }).fill("0.75");
    await tool("Add vertex at coordinates").click();
    await expect(author.getByTestId("topology-visual-counts")).toContainText("5 vertices");
    await view("Algebra View");
    await expect(panel).toContainText("A certified surface with exact cellular data is required.");
    await expect(results).toHaveCount(0);
    await view("Visual Cell Authoring");
    await tool("Undo cell edit").click();
    await view("Algebra View");
    await expect(run).toBeEnabled();
    await expect(results).toHaveCount(0);
    await expect(panel.getByRole("combobox", { name: "Relative to" })).toHaveValue("all");

    await view("Preset mode");
    await preset("mobius_from_rectangle");
    await view("Algebra View");
    await run.click();
    await showGroups(["0", "Z/2Z", "0"]);
    await expect(group(1)).toContainText("Order 2 representative");
    await expect(group(1).getByRole("button", { name: "1 · qE1", exact: true })).toBeVisible();

    await preset("torus_square");
    await view("Algebra View");
    await expect(panel).toContainText("This certified surface has no boundary.");
    await expect(results).toHaveCount(0);
    await expect(run).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});

test("distinguishes matching homology with mod-2 cup products on authored simplicial complexes", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    await page.getByTestId("topology-preset-card-torus_square").click();
    await view("Algebra View");
    const panel = page.getByRole("region", { name: "Cup products over F₂", exact: true });
    const compute = panel.getByRole("button", { name: "Compute cup products", exact: true });
    const result = panel.getByRole("region", { name: "Cup-product result", exact: true });
    const table = result.getByRole("table", { name: "Degree-one cup products", exact: true });
    await expect(panel).toContainText("The quotient contains a loop edge.");
    await expect(compute).toHaveCount(0);

    await view("Editor mode");
    const finite = page.getByTestId("topology-finite-source-editor");
    await finite.getByText("Finite CW / simplicial authoring", { exact: true }).click();
    await finite.getByLabel("Finite source kind", { exact: true }).selectOption("simplicial");
    const apply = async (fixture: typeof cupProductTorus) => {
      await finite.getByLabel("Complex name", { exact: true }).fill(fixture.name);
      await finite.getByLabel("Finite source vertices", { exact: true }).fill(fixture.vertices);
      await finite.getByLabel("Finite source edges", { exact: true }).fill(fixture.edges);
      await finite.getByLabel("Finite source faces", { exact: true }).fill(fixture.faces);
      await finite.getByRole("button", { name: "Apply finite source", exact: true }).click();
      await expect(compute).toBeEnabled();
      await expect(page.getByTestId("topology-algebra-z-h1").locator("strong").first()).toHaveText("H1(X; Z) ≅ Z^2");
      await expect(page.getByTestId("topology-algebra-z-h2").locator("strong").first()).toHaveText("H2(X; Z) ≅ Z");
    };

    await apply(cupProductTorus);
    await compute.press("Enter");
    await expect(table.getByRole("cell")).toHaveText(["0", "β1", "β1", "0"]);
    await result.getByText("Cohomology bases", { exact: true }).click();
    await expect(result).toContainText("α1 is dual to H1-mod2-1.");
    await expect(result).toContainText("β1 is dual to H2-mod2-1.");

    await apply(cupProductWedge);
    await expect(result).toHaveCount(0);
    await compute.click();
    await expect(table.getByRole("cell")).toHaveText(["0", "0", "0", "0"]);
    await result.getByText("Cohomology bases", { exact: true }).click();
    await result.getByRole("button", { name: "qF0", exact: true }).click();
    await expect(page.getByTestId("topology-complex-selected-cell")).toContainText("2-cell qF0");
    await view("Diagram View");
    await page.getByTestId("topology-source-undo").click();
    await view("Algebra View");
    await expect(compute).toBeEnabled();
    await expect(result).toHaveCount(0);
    await compute.click();
    await expect(table.getByRole("cell")).toHaveText(["0", "β1", "β1", "0"]);
  } finally { await closeSurfaceApp(ctx); }
});
