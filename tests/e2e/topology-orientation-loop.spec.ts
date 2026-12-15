import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("lifts a signed Möbius walk through the orientation cover without editing the source", async () => {
  const ctx = await launchSurfaceApp();
  try {
    const { page } = ctx;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-topology").click();
    const view = (name: string) => page.getByRole("button", { name, exact: true }).click();
    const preset = (id: string) => page.getByTestId(`topology-preset-card-${id}`).click();
    const classification = page.getByTestId("topology-surface-classification-label");
    const source = page.getByTestId("topology-source-provenance").locator("[title]").first();
    const author = page.getByTestId("topology-visual-author");
    const tool = (name: string) => author.getByRole("button", { name, exact: true });
    const trace = author.getByRole("region", { name: "Trace integral 1-chain", exact: true });
    const panel = trace.getByRole("region", { name: "Orientation loop lift", exact: true });
    const run = panel.getByRole("button", { name: "Lift loop to orientation cover", exact: true });
    const verdict = panel.getByRole("status");
    const evidence = panel.getByRole("list", { name: "Signed lifted edges" }).getByRole("listitem");
    const direction = trace.getByRole("combobox", { name: "Next traversal direction", exact: true });
    const traverse = (id: string) => author.getByTestId(`topology-visual-edge-${id}`).press("Enter");
    const clear = () => trace.getByRole("button", { name: "Clear trace", exact: true }).click();

    await preset("mobius_from_rectangle");
    await view("Algebra View");
    await expect(classification).toContainText("Möbius band");
    const originalHash = (await source.getAttribute("title"))!;
    await view("Visual Cell Authoring");
    await tool("Trace 1-chain").click();
    await expect(run).toBeDisabled();

    await traverse("e0");
    await traverse("e1");
    await run.press("Enter");
    await expect(verdict).toHaveText(/Reverses orientation\. Start lift (v\d+) · End lift (v\d+)/);
    const once = (await verdict.textContent())!.match(/Start lift (v\d+) · End lift (v\d+)/)!;
    expect(once[1]).not.toBe(once[2]);
    await panel.getByText("Inspect signed lifted edges", { exact: true }).click();
    await expect(evidence).toHaveCount(2);

    await traverse("e0");
    await expect(verdict).toHaveCount(0);
    await traverse("e1");
    await run.click();
    await expect(verdict).toHaveText(`Preserves orientation. Start lift ${once[1]} · End lift ${once[1]}`);
    await panel.getByText("Inspect signed lifted edges", { exact: true }).click();
    await expect(evidence).toHaveCount(4);

    await clear();
    await traverse("e0");
    await direction.selectOption("-1");
    await traverse("e2");
    await run.click();
    await expect(verdict).toHaveText(`Preserves orientation. Start lift ${once[1]} · End lift ${once[1]}`);
    await panel.getByText("Inspect signed lifted edges", { exact: true }).click();
    await expect(evidence.last()).toContainText(/e\d+⁻¹ over qE2/);

    await clear();
    await direction.selectOption("1");
    await traverse("e0");
    await traverse("e2");
    await run.click();
    await expect(verdict).toHaveText("Broken join 1 → 2. Occurrence 1 ends at qV1. Occurrence 2 starts at qV0.");
    await expect(panel.getByText("Inspect signed lifted edges", { exact: true })).toHaveCount(0);
    await expect(tool("Undo cell edit")).toBeDisabled();
    await expect(tool("Redo cell edit")).toBeDisabled();
    await view("Diagram View");
    await expect(source).toHaveAttribute("title", originalHash);

    await preset("torus_square");
    await view("Visual Cell Authoring");
    await tool("Trace 1-chain").click();
    await expect(panel).toHaveCount(0);
  } finally { await closeSurfaceApp(ctx); }
});
