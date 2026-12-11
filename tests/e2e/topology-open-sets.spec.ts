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
