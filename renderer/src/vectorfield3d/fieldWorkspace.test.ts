import { expect, it } from "vitest";
import type { VectorField3DWorkspace } from "@math3d/core";
import { fieldJourney, readPanels } from "./FieldWorkspaceTools";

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
