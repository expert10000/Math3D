import { expect, test } from "@playwright/test";
import { TOPOLOGY_PRESET_BY_ID } from "../../renderer/src/topology/presets";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";

test("Topology starters agree with their certificates and edited cylinder falls back to a schematic", async () => {
  const ctx = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await ctx.page.getByRole("button", { name: "Preset mode", exact: true }).click();
    await expect(ctx.page.getByTestId("topology-preset-card-dunce_cap")).toContainText("Moore");
    for (const [id, label] of [
      ["cone", "Disk (orientable genus 0, boundary 1)"],
      ["suspension", "Sphere (orientable genus 0)"],
      ["sphere_boundary_contraction", "Sphere (orientable genus 0)"],
    ]) {
      await ctx.page.getByTestId(`topology-preset-card-${id}`).click();
      await ctx.page.getByRole("button", { name: "Algebra View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-surface-classification-label")).toContainText(label!);
      await expect(ctx.page.getByTestId("topology-algebra-euler-check")).toContainText("PASS");
      await ctx.page.getByRole("button", { name: "Realization View", exact: true }).click();
      await expect(ctx.page.getByTestId("topology-realization-authority")).toHaveAttribute("data-realization-kind", "embedded");
      await expect(ctx.page.getByTestId("topology-story-formal-certificate")).toContainText(label!);
    }
    await ctx.page.getByTestId("topology-preset-card-cylinder").click();
    await ctx.page.getByRole("button", { name: "Editor mode", exact: true }).click();
    await ctx.page.getByText("Raw JSON editor", { exact: true }).click();
    const diagram = TOPOLOGY_PRESET_BY_ID.get("cylinder")!.buildDiagram();
    diagram.edgePairings = {};
    diagram.edgeLabels = { e0: "a", e1: "b", e2: "c", e3: "d" };
    await ctx.page.getByTestId("topology-source-json").fill(JSON.stringify(diagram));
    await ctx.page.getByRole("button", { name: "Apply JSON", exact: true }).click();
    await ctx.page.getByRole("button", { name: "Realization View", exact: true }).click();
    await expect(ctx.page.getByTestId("topology-realization-authority")).toHaveAttribute("data-realization-kind", "schematic");
    await expect(ctx.page.getByTestId("topology-story-formal-certificate")).toHaveCount(0);
    await ctx.page.getByRole("button", { name: "Diagram View", exact: true }).click();
    await ctx.page.getByTestId("topology-source-undo").click();
    await ctx.page.getByRole("button", { name: "Realization View", exact: true }).click();
    await expect(ctx.page.getByTestId("topology-realization-authority")).toHaveAttribute("data-realization-kind", "embedded");
    await expect(ctx.page.getByTestId("topology-story-formal-certificate")).toContainText("Cylinder / annulus");
  } finally {
    await closeSurfaceApp(ctx);
  }
});
