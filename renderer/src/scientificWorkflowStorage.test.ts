import { afterEach, describe, expect, it, vi } from "vitest";
import { loadScientificWorkflowRuns, saveScientificWorkflowRun } from
  "./scientificWorkflowStorage";

afterEach(() => vi.unstubAllGlobals());

describe("scientific workflow run storage", () => {
  it("migrates earlier saved runs while keeping their workflow source identity", () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => { entries.set(key, value); } });
    const input = { first: [0, 0, 0], second: [0, 3, 4] };
    entries.set("math3d.scientificWorkflowRuns.v1", JSON.stringify([{
      schemaVersion: 1, id: "run_legacy", title: "Distance", savedAt: "2026-11-29T00:00:00.000Z",
      steps: [{ id: "distance", operationId: "geometry.distance.euclidean", input,
        parameters: {}, output: { distance: 5 } }],
    }]));
    const migrated = loadScientificWorkflowRuns();
    expect(migrated).toHaveLength(1);
    expect(migrated[0].schemaVersion).toBe(2);
    expect(migrated[0].steps[0].resolvedInput).toEqual(input);
    expect(migrated[0].steps[0].result.sourceReference).toBe("workflow:run_legacy:distance");
    expect(saveScientificWorkflowRun(migrated[0])).toHaveLength(1);
    expect(loadScientificWorkflowRuns()).toHaveLength(1);
  });
});
