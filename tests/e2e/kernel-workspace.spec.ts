import { expect, test } from "@playwright/test";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState, type LaunchedSurfaceApp } from "./helpers/surfaceAppHarness";

test("GK16/GK17 shared provenance and mixed workspace replay are visible in the app", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-volume").click();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    const panel = ctx.page.getByTestId("kernel-workspace-panel");
    await expect(panel.getByTestId("kernel-platform-capabilities")).toContainText("Platform: desktop");
    await expect(panel.getByTestId("kernel-active-evidence")).toContainText("volume · current");
    await panel.getByTestId("kernel-workspace-save").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
    const saved = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1") ?? "{}"));
    expect(saved.format).toBe("math3d.mixed-workspace");
    expect(saved.entries.map((entry: { module: string }) => entry.module)).toEqual(expect.arrayContaining(["geometry", "surface", "curve", "volume", "complex"]));
    expect(JSON.stringify(saved)).not.toContain('"scalars"');
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
    await expect(panel.getByTestId("kernel-workspace-entry-volume")).toBeVisible();
    await ctx.page.getByTestId("workspace-nav-topology").click();
    await expect(panel.getByTestId("kernel-active-evidence")).toContainText("topology · current");
    await panel.getByTestId("kernel-workspace-save").click();
    const withTopology = await ctx.page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1") ?? "{}"));
    expect(withTopology.entries.some((entry: { module: string }) => entry.module === "topology")).toBe(true);
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
    await expect(ctx.page.getByTestId("project-volume-editor")).toHaveCount(0);
    await panel.getByTestId("kernel-workspace-entry-volume").getByRole("button").click();
    await expect(ctx.page.getByTestId("project-volume-editor")).toBeVisible();
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("GK16 lineage navigates from an extracted result to its Volume source", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    await resetSurfaceAppState(ctx.page);
    await ctx.page.getByTestId("workspace-nav-volume").click();
    await ctx.page.getByTestId("volume-detailed-controls").getByTestId("volume-apply-isosurface").click();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    const panel = ctx.page.getByTestId("kernel-workspace-panel");
    await panel.getByTestId("kernel-workspace-save").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
    await expect(panel.getByTestId("kernel-workspace-lineage").first()).toContainText("volume.extract.isosurface");
    await panel.getByTestId("kernel-workspace-lineage").first().getByRole("button", { name: "Go to volume source" }).click();
    await expect(ctx.page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
    await ctx.page.reload();
    await expect(ctx.page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
    await ctx.page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-reopened")).toContainText(/[1-9]\d* missing artifacts/);
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});

test("mixed workspace Volume reopen installs the saved editor, settings and undo cursor", async () => {
  let ctx: LaunchedSurfaceApp | null = null;
  try {
    ctx = await launchSurfaceApp();
    const page = ctx.page;
    await resetSurfaceAppState(page);
    await page.getByTestId("workspace-nav-volume").click();
    const controls = page.getByTestId("volume-detailed-controls");
    const panel = page.getByTestId("kernel-workspace-panel");
    const inspector = page.getByTestId("volume-inspector");
    const save = async () => {
      await page.getByTestId("kernel-workspace-toggle").click();
      await panel.getByTestId("kernel-workspace-save").click();
      await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Saved");
      const entry = await page.evaluate(() => JSON.parse(localStorage.getItem("math3d.mixed-workspace.v1")!).entries
        .find((candidate: { module: string }) => candidate.module === "volume"));
      await page.getByTestId("kernel-workspace-toggle").click();
      return entry;
    };
    const reopen = async () => {
      await page.reload();
      await expect(page.getByRole("heading", { name: /^math3d$/i, level: 1 })).toBeVisible();
      await page.getByTestId("kernel-workspace-toggle").click();
      await panel.getByTestId("kernel-workspace-reopen").click();
      await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Reopened and replay-verified");
      await expect(page.getByTestId("workspace-nav-volume")).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("project-volume-editor")).toBeVisible();
      await page.getByTestId("kernel-workspace-toggle").click();
    };

    await page.getByTestId("shared-inspector-tab-analysis").click();
    await inspector.getByTestId("volume-inspector-view").selectOption("analysis");
    await inspector.getByLabel("Volume analysis threshold").fill("0.125");
    await inspector.getByTestId("volume-inspector-view").selectOption("segmentation");
    await inspector.getByLabel("Volume segmentation threshold").fill("0.25");
    const initial = await save();
    await controls.getByLabel("Volume dim Ny").fill("61");
    await controls.getByTestId("volume-apply-sampling").click();
    const edited = await save();
    expect(edited.expected.id).toBe(initial.expected.id);
    expect(edited.expected.revision).toBeGreaterThan(initial.expected.revision);
    expect(edited.expected.structuralHash).not.toBe(initial.expected.structuralHash);
    expect(edited.replay.payload.cursor).toBeGreaterThan(initial.replay.payload.cursor);

    await reopen();
    const editor = page.getByTestId("project-volume-editor");
    await expect(editor).toContainText(`revision ${edited.expected.revision}`);
    await expect(editor).toContainText(/× 61 ×/);
    await expect(inspector.getByTestId("volume-kernel-document")).toContainText(edited.expected.id);
    await page.getByTestId("shared-inspector-tab-analysis").click();
    await inspector.getByTestId("volume-inspector-view").selectOption("analysis");
    await expect(inspector.getByLabel("Volume analysis threshold")).toHaveValue("0.125");
    await inspector.getByTestId("volume-inspector-view").selectOption("segmentation");
    await expect(inspector.getByLabel("Volume segmentation threshold")).toHaveValue("0.25");
    await expect(editor.getByTestId("project-volume-undo")).toBeEnabled();
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
    const reopened = await save();
    expect(reopened.expected).toEqual(edited.expected);
    expect(reopened.replay).toEqual(edited.replay);

    await editor.getByTestId("project-volume-undo").click();
    await expect(editor).not.toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-redo")).toBeEnabled();
    const undone = await save();
    expect(undone.expected.structuralHash).toBe(initial.expected.structuralHash);
    expect(undone.expected.revision).toBeGreaterThan(edited.expected.revision);
    expect(undone.replay.payload.cursor).toBe(edited.replay.payload.cursor - 1);

    await reopen();
    await expect(editor).toContainText(`revision ${undone.expected.revision}`);
    await editor.getByTestId("project-volume-redo").click();
    await expect(editor).toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
    const redone = await save();
    expect(redone.expected.structuralHash).toBe(edited.expected.structuralHash);
    expect(redone.expected.revision).toBeGreaterThan(undone.expected.revision);

    // Keep the command valid as JSON while changing the generation it produces.
    await page.evaluate(() => {
      const key = "math3d.mixed-workspace.v1";
      const document = JSON.parse(localStorage.getItem(key)!);
      const volume = document.entries.find((entry: { module: string }) => entry.module === "volume");
      const sourceEdit = volume.replay.payload.transactions.find((entry: { forward: { command: { type: string } } }) =>
        entry.forward.command.type === "volume.source.replace");
      sourceEdit.forward.command.payload.spatial.origin[0] += 1;
      localStorage.setItem(key, JSON.stringify(document));
    });
    await page.getByTestId("kernel-workspace-toggle").click();
    await panel.getByTestId("kernel-workspace-reopen").click();
    await expect(panel.getByTestId("kernel-workspace-message")).toContainText("Replay diverged");
    await page.getByTestId("kernel-workspace-toggle").click();
    await expect(editor).toContainText(`revision ${redone.expected.revision}`);
    await expect(editor).toContainText(/× 61 ×/);
    await expect(editor.getByTestId("project-volume-undo")).toBeEnabled();
    await expect(editor.getByTestId("project-volume-redo")).toBeDisabled();
  } finally { if (ctx) await closeSurfaceApp(ctx); }
});
