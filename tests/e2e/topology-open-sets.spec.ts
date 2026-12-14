import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("constructs finite topologies, exposes witnesses, and preserves exploration", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    const openExplorer = () => ctx.page.getByRole("button", { name: "Open Sets & Topologies", exact: true }).click();
    await openExplorer();
    const explorer = ctx.page.getByTestId("topology-open-sets-explorer"), verdict = explorer.getByTestId("topology-open-sets-verdict");
    await expect(verdict).toContainText("Valid topology");
    await expect(verdict).toContainText("8 of 8");
    await ctx.page.screenshot({ path: test.info().outputPath("open-sets.png") });
    await explorer.getByTestId("topology-open-subset-3").click();
    await expect(verdict).toContainText("Not a topology");
    const union = explorer.getByTestId("topology-open-sets-union");
    await expect(union).toContainText("{a} ∪ {b} = {a, b} ∉ T");
    await union.getByRole("button", { name: "Show counterexample" }).click();
    await expect(explorer.getByTestId("topology-open-sets-focus")).toContainText("red missing result = {a, b}");
    await union.getByRole("button", { name: "Add missing set" }).click();
    await expect(verdict).toContainText("Valid topology");
    await explorer.getByTestId("topology-open-subset-1").click();
    await expect(explorer.getByTestId("topology-open-sets-intersection")).toContainText("{a, b} ∩ {a, c} = {a} ∉ T");
    await explorer.getByRole("button", { name: "Complete to smallest topology" }).click();
    await expect(verdict).toContainText("Valid topology");
    await explorer.getByRole("button", { name: "Indiscrete", exact: true }).click();
    await expect(verdict).toContainText("2 of 8");
    await explorer.getByRole("button", { name: "Example", exact: true }).click();
    await expect(verdict).toContainText("4 of 8");
    await expect(verdict).toContainText("Valid topology");
    await ctx.page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await openExplorer();
    await expect(verdict).toContainText("4 of 8");
    await explorer.getByLabel("Universe elements", { exact: true }).fill("a, a");
    await explorer.getByRole("button", { name: "Apply universe", exact: true }).click();
    await expect(explorer.getByRole("alert")).toContainText("distinct");
    await expect(explorer.getByTestId("topology-open-sets-universe")).toContainText("{a, b, c}");
    await explorer.getByLabel("Universe elements", { exact: true }).fill("");
    await explorer.getByRole("button", { name: "Apply universe", exact: true }).click();
    await expect(verdict).toContainText("Valid topology");
    await expect(verdict).toContainText("1 of 1");
    await explorer.getByRole("button", { name: "Clear family", exact: true }).click();
    await expect(verdict).toContainText("Not a topology");
    const node = explorer.getByRole("button", { name: "Toggle ∅ = X", exact: true });
    await node.focus(); await node.press("Enter");
    await expect(verdict).toContainText("Valid topology");
    await ctx.page.getByTestId("workspace-nav-mesh").click();
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await openExplorer();
    await expect(verdict).toContainText("1 of 1");
  } finally { await closeSurfaceApp(ctx); }
});

test("shows minimal neighborhoods and highlights one without editing the open family", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    await page.getByRole("button", { name: "Open Sets & Topologies", exact: true }).click();
    const explorer = page.getByTestId("topology-open-sets-explorer");
    const analysis = explorer.getByRole("region", { name: "Minimal open neighborhoods", exact: true });
    const transfer = explorer.getByTestId("topology-finite-transfer");
    const diagram = explorer.getByTestId("topology-open-sets-lattice");
    const wholeSpace = diagram.getByRole("button", { name: "Toggle X = {a, b, c}", exact: true });
    const example = {
      format: "math3d-finite-topology", version: 1, universe: ["a", "b", "c"], openSets: [[], ["a"], ["a", "b", "c"]],
    };
    const importFamily = async (family: typeof example) => {
      await transfer.getByLabel("Finite-topology import JSON", { exact: true }).fill(JSON.stringify(family));
      await transfer.getByRole("button", { name: "Import JSON", exact: true }).click();
    };

    await expect(analysis.getByRole("rowheader")).toHaveText(["{a}", "{b}", "{c}"]);
    await expect(analysis.getByRole("button", { name: "Show neighborhood {b}", exact: true })).toBeVisible();
    await expect(analysis).toContainText("Every pair of distinct points can be distinguished");
    await transfer.getByText("Import / export finite topology", { exact: true }).click();
    await importFamily(example);
    await expect(analysis).toContainText("Not T₀");
    const row = analysis.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "{b, c}", exact: true }) });
    await expect(analysis.getByRole("rowheader")).toHaveText(["{a}", "{b, c}"]);
    await expect(analysis.getByRole("button", { name: "Show neighborhood {a}", exact: true })).toBeVisible();
    const show = row.getByRole("button", { name: "Show neighborhood X = {a, b, c}", exact: true });
    const currentTopology = transfer.getByLabel("Current finite-topology JSON", { exact: true });
    const before = await currentTopology.inputValue();
    await show.focus();
    await page.keyboard.press("Enter");
    await expect(show).toBeFocused();
    await expect(show).toHaveAttribute("aria-pressed", "true");
    await expect(analysis.getByRole("status")).toHaveText("Highlighted X = {a, b, c} in the subset diagram.");
    await expect(wholeSpace.locator("rect")).toHaveAttribute("stroke-dasharray", "5 2");
    await expect(wholeSpace).toHaveAttribute("aria-pressed", "true");
    await expect(currentTopology).toHaveValue(before);
    await page.keyboard.press("Space");
    await expect(show).toHaveAttribute("aria-pressed", "false");
    await expect(wholeSpace.locator("rect")).not.toHaveAttribute("stroke-dasharray", "5 2");

    await show.press("Enter");
    await importFamily(example);
    await expect(show).toHaveAttribute("aria-pressed", "false");
    await show.press("Enter");
    await explorer.getByTestId("topology-open-subset-3").click();
    await expect(analysis).toContainText("Every pair of distinct points can be distinguished");
    await expect(wholeSpace.locator("rect")).not.toHaveAttribute("stroke-dasharray", "5 2");

    await importFamily({ ...example, openSets: [[], ["a"], ["b"], ["a", "b", "c"]] });
    await expect(analysis).toHaveCount(0);
    await expect(explorer.getByTestId("topology-open-sets-union")).toContainText("{a} ∪ {b} = {a, b} ∉ T");
  } finally { await closeSurfaceApp(ctx); }
});

test("builds editable order complexes from open sets and undoes each handoff", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const explorer = page.getByTestId("topology-open-sets-explorer");
    const orderComplex = explorer.getByRole("region", { name: "Order complex", exact: true });
    const build = orderComplex.getByRole("button", { name: "Build order complex", exact: true });
    const counts = page.getByTestId("topology-count-source");
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const undo = page.getByTestId("topology-source-undo");
    const h = (degree: number) => page.getByTestId(`topology-algebra-z-h${degree}`).locator("strong").first();
    const importFamily = async (universe: string[], openSets: string[][]) => {
      const transfer = explorer.getByTestId("topology-finite-transfer");
      const importField = transfer.getByLabel("Finite-topology import JSON", { exact: true });
      if (!await importField.isVisible()) await transfer.getByText("Import / export finite topology", { exact: true }).click();
      await importField.fill(JSON.stringify({ format: "math3d-finite-topology", version: 1, universe, openSets }));
      await transfer.getByRole("button", { name: "Import JSON", exact: true }).click();
    };

    await page.getByTestId("topology-preset-card-torus_square").click();
    await view("Algebra View");
    await expect(h(1)).toHaveText("H1(X; Z) ≅ Z^2");
    const initialHash = (await source.getAttribute("title"))!;

    await view("Open Sets & Topologies");
    await importFamily(["a", "b", "c"], [[], ["a"], ["b"], ["a", "b", "c"]]);
    await expect(orderComplex).toContainText("Complete a valid topology");
    await expect(build).toBeDisabled();
    await importFamily(["a", "b", "c", "d"], [[], ["d"], ["c", "d"], ["b", "c", "d"], ["a", "b", "c", "d"]]);
    await expect(orderComplex).toContainText("requires a 3-simplex");
    await expect(build).toBeDisabled();

    const spherePoints = ["a", "b", "c", "d", "e", "f"];
    const sphereOpens = [0, 16, 32, 48, 52, 56, 60, 61, 62, 63]
      .map((mask) => spherePoints.filter((_, index) => mask & (1 << index)));
    await importFamily(spherePoints, sphereOpens);
    await expect(orderComplex.getByTestId("topology-order-complex-counts")).toHaveText("6 vertices · 12 edges · 8 triangles");
    await expect(build).toBeEnabled();
    await build.press("Enter");
    await expect(page.getByRole("button", { name: "Algebra View", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(counts).toContainText("V 6, E 12, F 8");
    await expect(h(0)).toHaveText("H0(X; Z) ≅ Z");
    await expect(h(1)).toHaveText("H1(X; Z) ≅ 0");
    await expect(h(2)).toHaveText("H2(X; Z) ≅ Z");
    const sphereHash = (await source.getAttribute("title"))!;

    await view("Open Sets & Topologies");
    await importFamily(["a", "b", "c"], [[], ["a", "b", "c"]]);
    await expect(orderComplex.getByRole("listitem")).toHaveText(["p0 = {a, b, c}"]);
    await expect(orderComplex.getByTestId("topology-order-complex-counts")).toHaveText("1 vertex · 0 edges · 0 triangles");
    await build.click();
    await expect(counts).toContainText("V 1, E 0, F 0");
    await expect(h(2)).toHaveText("H2(X; Z) ≅ 0");

    await view("Diagram View");
    await undo.click();
    await expect(source).toHaveAttribute("title", sphereHash);
    await undo.click();
    await expect(source).toHaveAttribute("title", initialHash);
    await expect(undo).toBeDisabled();
    await view("Algebra View");
    await expect(h(1)).toHaveText("H1(X; Z) ≅ Z^2");
  } finally { await closeSurfaceApp(ctx); }
});

test("checks finite self-maps on the order complex without editing the source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const undo = page.getByTestId("topology-source-undo");
    await expect(undo).toBeDisabled();
    const initialHash = await source.getAttribute("title");
    expect(initialHash).toBeTruthy();

    await page.getByRole("button", { name: "Open Sets & Topologies", exact: true }).click();
    const explorer = page.getByTestId("topology-open-sets-explorer");
    const transfer = explorer.getByTestId("topology-finite-transfer");
    await transfer.getByText("Import / export finite topology", { exact: true }).click();
    const universe = ["a", "b", "c", "d", "e", "f"];
    const openSets = [0, 16, 32, 48, 52, 56, 60, 61, 62, 63].map((mask) => universe.filter((_, i) => mask & (1 << i)));
    await transfer.getByLabel("Finite-topology import JSON", { exact: true }).fill(
      JSON.stringify({ format: "math3d-finite-topology", version: 1, universe, openSets }),
    );
    await transfer.getByRole("button", { name: "Import JSON", exact: true }).click();

    const panel = explorer.getByRole("region", { name: "Check a self-map", exact: true });
    const check = panel.getByRole("button", { name: "Check self-map", exact: true });
    const multiplier = panel.getByTestId("topology-self-map-multiplier");
    const assignImage = (from: string, label: string) => panel.getByRole("combobox", { name: `Image of ${from}`, exact: true }).selectOption({ label });
    const checkMap = () => check.press("Enter");
    await checkMap();
    await expect(multiplier).toHaveText("Induced H₂ multiplier +1");
    await assignImage("e", "f");
    await expect(multiplier).toHaveCount(0);
    await assignImage("f", "e");
    await checkMap();
    await expect(multiplier).toHaveText("Induced H₂ multiplier -1");
    await panel.getByText("Inspect signed triangle evidence", { exact: true }).click();
    await expect(panel.getByText(/^Image f∗/)).toBeVisible();

    for (const from of universe) await assignImage(from, "e");
    await checkMap();
    await expect(multiplier).toHaveText("Induced H₂ multiplier 0");
    await panel.getByText("Inspect signed triangle evidence", { exact: true }).click();
    await expect(panel.locator("dd").last()).toHaveText("0");

    for (const from of universe) await assignImage(from, from);
    await assignImage("a", "e");
    await assignImage("e", "a");
    await checkMap();
    await expect(panel.getByRole("status")).toContainText("a ≤ c has images e ≰ c");
    await expect(multiplier).toHaveCount(0);
    await explorer.getByRole("button", { name: "Indiscrete", exact: true }).click();
    await expect(panel.getByRole("status")).toBeEmpty();
    await checkMap();
    await expect(panel.getByRole("status")).toContainText("{a, b, c, d, e, f} → {a, b, c, d, e, f}");
    await expect(panel.getByRole("status")).toContainText("H₂ = 0");
    await expect(multiplier).toHaveCount(0);
    await explorer.getByRole("button", { name: "Clear family", exact: true }).click();
    await expect(panel).toHaveCount(0);

    await page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await expect(source).toHaveAttribute("title", initialHash!);
    await expect(undo).toBeDisabled();
  } finally { await closeSurfaceApp(ctx); }
});
