import { expect, it } from "vitest";
import { createLorenzDynamicsLab, defaultVectorField3DWorkspace, reviseFieldExplorerWorkflow,
  reviseVectorField3DWorkspace, serializeVectorField3DDocument } from "@math3d/core";
import { portableScientificProjectFixture } from "../../../tests/fixtures/graph-field/portableScientificProject";
import { readPanels } from "./FieldWorkspaceTools";
import { fieldJourneyAdapter, fieldWorkspacePresentation } from "./fieldJourneyAdapter";

it("bounds both panel widths and recovers from corrupt local preferences", () => {
  const valid = { sources: 230, inspector: 350, hideSources: true, hideInspector: false };
  expect(readPanels(JSON.stringify(valid))).toEqual(valid);
  for (const raw of ["{", "null", JSON.stringify({ ...valid, sources: 5000 })])
    expect(readPanels(raw).sources).toBe(300);
});

it("switches presentation without writing panel preferences", () => {
  const panels = { hideSources: false, hideInspector: true };
  expect(fieldWorkspacePresentation("native", "quad", panels)).toEqual({ sources: false, inspector: false, guide: false });
  expect(fieldWorkspacePresentation("guided", "quad", panels)).toEqual({ sources: true, inspector: false, guide: true });
  expect(fieldWorkspacePresentation("full", "quad", panels)).toEqual({ sources: true, inspector: false, guide: false });
});

it("stages an exact physical pick and detects intervening checkpoint edits", () => {
  const document = createLorenzDynamicsLab();
  const workspace = defaultVectorField3DWorkspace(document.source);
  const saved = reviseVectorField3DWorkspace(document, { ...workspace, layout: "quad", viewsLinked: true,
    cameraState: { position: [1, 2, 3], target: [0.125, 0, 0], zoom: 1 } });
  const serialized = serializeVectorField3DDocument(saved);
  const key = fieldJourneyAdapter.key(saved);
  const probe = [1 / 3, 2, 3] as const;
  const plan = fieldJourneyAdapter.prepare(saved, { selectedLayer: "xz", probe });
  expect(plan.identity).toEqual(saved.identity);
  expect(plan.workspace).toMatchObject({ layout: "quad", probe, selectedLayer: "xz", sliceCoordinates: probe,
    clipBounds: workspace.clipBounds, cameraState: saved.workspace.cameraState });
  expect(fieldJourneyAdapter.key(plan)).not.toBe(key);
  expect(serializeVectorField3DDocument(saved)).toBe(serialized);
  expect(() => fieldJourneyAdapter.prepare(saved, { selectedLayer: "xz", probe: [1e6, 0, 0] })).toThrow();
  const bundled = portableScientificProjectFixture().document;
  const unresolved = reviseFieldExplorerWorkflow(bundled, { comparisonVisible: true });
  expect(() => fieldJourneyAdapter.key(unresolved)).toThrow(/baseline/);
});

it("keeps the optional inspector state absent when picking in a legacy view", () => {
  const document = createLorenzDynamicsLab();
  const picked = fieldJourneyAdapter.prepare(document, { selectedLayer: "xy", probe: [0, 0, 0] }, false);
  expect(picked.workspace?.probe).toEqual([0, 0, 0]);
  expect(picked.workspace).not.toHaveProperty("explorer");
});
