import { expect, it } from "vitest";
import { defaultVectorField3DWorkspace, reviseFieldExplorerWorkflow, type VectorField3DWorkspace } from "@math3d/core";
import { portableScientificProjectFixture } from "../../../tests/fixtures/graph-field/portableScientificProject";
import { fieldJourney, fieldJourneyDocument, readPanels } from "./FieldWorkspaceTools";

it("bounds both panel widths and recovers from corrupt local preferences", () => {
  const valid = { sources: 230, inspector: 350, hideSources: true, hideInspector: false };
  expect(readPanels(JSON.stringify(valid))).toEqual(valid);
  for (const raw of ["{", "null", JSON.stringify({ ...valid, sources: 5000 })])
    expect(readPanels(raw).sources).toBe(300);
});

it("keeps native state and supplies field-only guided and split entry hints", () => {
  const view = { layout: "quad" } as VectorField3DWorkspace;
  expect(fieldJourney("native", view)).toMatchObject({ layout: "quad", preserveComparison: true });
  expect(fieldJourney("guided", view)).toMatchObject({ layout: "three-pane", guide: true });
  expect(fieldJourney("split", view)).toMatchObject({ layout: "split", preserveComparison: false });
});

it("re-enters a native checkpoint with its original comparison, preserving ownership in every mode", () => {
  const { document } = portableScientificProjectFixture();
  const saved = reviseFieldExplorerWorkflow(document, { comparisonVisible: true });
  const expected = saved.workspace ?? defaultVectorField3DWorkspace(saved.source);
  for (const [mode, layout] of [["guided", "three-pane"], ["split", "split"]] as const) {
    const temporary = fieldJourneyDocument(mode, saved);
    expect(temporary.identity).toEqual(saved.identity);
    expect(temporary.workspace?.layout).toBe(layout);
    expect(temporary.workspace?.explorer?.comparisonVisible).toBe(false);
    expect(temporary.workspace?.probe).toEqual(expected.probe);
  }
  expect(fieldJourneyDocument("native", saved)).toBe(saved);
  expect(saved.workspace?.explorer?.comparisonVisible).toBe(true);
});
