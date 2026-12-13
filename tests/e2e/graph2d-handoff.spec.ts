import { expect, test } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { closeSurfaceApp, launchSurfaceApp, resetSurfaceAppState } from "./helpers/surfaceAppHarness";
import { editGraph, graphEditor, openGraphType, savedGraphDocument, savedMixedGraphEntries, saveGraphEditor } from "./helpers/graphAuthoring";
// Playwright's source transformer loads these workspace packages; their types are checked by the renderer/mobile gates.
const { parseWorkspaceProjectHandoff } = require(resolve("packages/core/src/index.ts"));
const { importMobileGraph, readMobileGraph, updateStoredMobileGraph } = require(resolve("apps/mobile/src/models/mobileGraphProject.ts"));
const { applyMobileGraphAuthoring, mobileGraphAuthoringAction, mobileGraphFunctionDraft } = require(resolve("apps/mobile/src/models/mobileGraphAuthoring.ts"));
const { serializeMobileProjectHandoff } = require(resolve("apps/mobile/src/models/mobileProjectTransfer.ts"));
const { Graph2DCommandAdapter } = require(resolve("packages/kernel/src/graph2dCommandAdapter.ts"));

test("G2D33 desktop file handoff returns mobile h and rejects later desktop divergence", async () => {
  const app = await launchSurfaceApp();
  try {
    await resetSurfaceAppState(app.page); await app.page.setViewportSize({ width: 1440, height: 850 });
    await app.page.getByTestId("workspace-nav-graphs").click();
    const functions = app.page.getByLabel("Graph functions");
    for (const [label, expression] of [["f", "x^2"], ["g", "2*x+1"]]) {
      await openGraphType(app.page, "Function");
      await graphEditor(app.page).getByLabel("Function name").fill(label);
      await graphEditor(app.page).getByLabel("Function expression").fill(expression);
      await saveGraphEditor(app.page);
    }
    await app.page.getByTestId("kernel-workspace-toggle").click();
    const exportedPath = resolve(`output/graph2d-g33-desktop-${Date.now()}.handoff.json`);
    await app.app.evaluate(({ session }, savePath) => {
      session.defaultSession.once("will-download", (_event, item) => item.setSavePath(savePath));
    }, exportedPath);
    await app.page.getByTestId("graph2d-handoff-export").click();
    await expect(app.page.getByTestId("kernel-workspace-message")).toContainText("Exported Graph handoff");
    await expect.poll(() => existsSync(exportedPath)).toBe(true);
    const raw = readFileSync(exportedPath, "utf8"), original = parseWorkspaceProjectHandoff(raw);
    let stored = importMobileGraph(raw, [], "desktop.handoff.json", 1, "desktop");
    const commands = new Graph2DCommandAdapter(readMobileGraph(stored)), doc = commands.document();
    commands.commitScene(applyMobileGraphAuthoring(doc, mobileGraphAuthoringAction({ objectId: null,
      draft: { ...mobileGraphFunctionDraft(doc, null), label: "h", expression: "sin(x)" } })), "create");
    stored = updateStoredMobileGraph(stored, commands.document(), 2);
    const returned = serializeMobileProjectHandoff(stored);
    await app.page.getByTestId("graph2d-handoff-import").setInputFiles({ name: "mobile.handoff.json", mimeType: "application/json", buffer: Buffer.from(returned) });
    await expect(app.page.getByTestId("kernel-workspace-message")).toContainText("Opened Graph handoff");
    await app.page.getByTestId("kernel-workspace-toggle").click();
    await expect(functions.getByRole("button", { name: "Select h", exact: true })).toBeVisible();
    await expect(app.page.locator('[data-graph2d-path="function_3"]')).toHaveAttribute("d", /[ML]/);
    await editGraph(app.page, "f");
    await graphEditor(app.page).getByLabel("Function expression").fill("3*x");
    await saveGraphEditor(app.page);
    await app.page.getByTestId("kernel-workspace-toggle").click();
    await app.page.getByTestId("graph2d-handoff-import").setInputFiles({ name: "stale.handoff.json", mimeType: "application/json", buffer: Buffer.from(returned) });
    await expect(app.page.getByTestId("kernel-workspace-message")).toContainText("Handoff conflict");
    await app.page.getByTestId("kernel-workspace-save").click();
    await expect(app.page.getByTestId("kernel-workspace-message")).toContainText("Saved");
    const [entry] = await savedMixedGraphEntries(app.page);
    expect(entry.replay?.format).toBe("math3d.graph2d-replay.v1");
    const graph = savedGraphDocument(entry);
    expect(graph.identity.id).toBe(original.projectId);
    expect(graph.source.objects[0]).toMatchObject({ expression: { source: "3*x" } });
    expect(graph.source.objects).toHaveLength(3);
  } finally { await closeSurfaceApp(app); }
});
