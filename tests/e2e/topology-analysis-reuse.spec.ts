import { expect, test } from "@playwright/test";
import { TOPOLOGY_PRESET_BY_ID } from "../../renderer/src/topology/presets";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Algebra reuse follows source edits and undo with current mathematical results and revisions", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await ctx.page.getByRole("button", { name: "Preset mode", exact: true }).click();
    await ctx.page.getByTestId("topology-preset-card-torus_square").click();
    await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
    const h1 = ctx.page.getByTestId("topology-algebra-z-h1");
    const provenance = ctx.page.getByTestId("topology-algebra-provenance");
    const revision = async () => Number((await provenance.textContent())!.match(/Source generation:\s*revision (\d+)/)![1]);
    await expect(h1).toContainText("Z^2");
    const originalRevision = await revision();
    await ctx.page.locator('[data-testid^="topology-algebra-matrix-boundary1-"]').first().click();
    await expect(h1).toContainText("Z^2");
    expect(await revision()).toBe(originalRevision);

    await ctx.page.getByRole("button", { name: "Editor mode", exact: true }).click();
    await ctx.page.getByText("Raw JSON editor", { exact: true }).click();
    await ctx.page.getByTestId("topology-source-json").fill(JSON.stringify(TOPOLOGY_PRESET_BY_ID.get("projective_plane")!.buildDiagram()));
    await ctx.page.getByRole("button", { name: "Apply JSON", exact: true }).click();
    await expect(h1).toContainText("Z/2Z");
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 1, 1");
    const editedRevision = await revision();
    expect(editedRevision).toBeGreaterThan(originalRevision);
    await ctx.page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await ctx.page.getByTestId("topology-source-undo").click();
    await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
    await expect(h1).toContainText("Z^2");
    await expect(ctx.page.getByTestId("topology-local-z2-betti")).toContainText("1, 2, 1");
    expect(await revision()).toBeGreaterThan(editedRevision);
    await expect(ctx.page.getByTestId("topology-integer-homology-status")).not.toContainText("EXACT · coefficients Z");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
