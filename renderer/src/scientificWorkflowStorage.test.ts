import { afterEach, describe, expect, it, vi } from "vitest";
import { loadScientificWorkflowRuns, saveScientificWorkflowRun } from
  "./scientificWorkflowStorage";
import { createScientificExperiment, createScientificRunEvidence,
  createScientificWorkflowDocument, createScientificWorkflowStoredRun } from "@math3d/core";
import { deleteScientificWorkflowDocument, loadScientificExperiments,
  loadScientificJourneys, loadScientificRunEvidence, saveScientificExperiment,
  saveScientificJourney, saveScientificRunEvidence, saveScientificWorkflowDocument } from
  "./scientificWorkflowStorage";

afterEach(() => vi.unstubAllGlobals());

describe("scientific workflow run storage", () => {
  it("retains linked Project research and prevents orphaning a Journey or run", () => {
    const entries = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => { entries.set(key, value); } });
    const savedAt = "2026-11-29T00:00:00.000Z";
    const projectId = "math3d:project:research";
    const step = { id: "distance", operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [0, 3, 4] }, parameters: {} };
    const workflow = createScientificWorkflowDocument({ id: "workflow1", title: "Distance",
      savedAt, projectId, journeyId: "journey1", steps: [step] });
    saveScientificWorkflowDocument(workflow);
    saveScientificJourney({ schemaVersion: 1, id: "journey1", projectId, title: "Measure",
      objective: "Examine a distance", stages: [{ id: "measure", title: "Measure",
        kind: "workflow", workflowId: workflow.id, instructions: "Run the workflow." }] });
    const experiment = createScientificExperiment({ schemaVersion: 1, id: "experiment1",
      workflowId: workflow.id, projectId, journeyId: "journey1", title: "Baseline",
      savedAt, steps: [step] }, workflow);
    saveScientificExperiment(experiment);
    const run = createScientificWorkflowStoredRun({ id: "run1", title: "Distance", savedAt,
      steps: [step], workflowId: workflow.id, experimentId: experiment.id,
      projectId, journeyId: "journey1",
      run: { steps: [{ id: step.id, operationId: step.operationId, resolvedInput: step.input,
        resolvedParameters: {}, output: { distance: 5 } }] } });
    saveScientificWorkflowRun(run);
    saveScientificRunEvidence(createScientificRunEvidence(run, experiment,
      { conclusions: ["Five units in this fixture."] }));
    expect(loadScientificJourneys()[0].stages[0].workflowId).toBe(workflow.id);
    expect(loadScientificExperiments()[0].workflowId).toBe(workflow.id);
    expect(loadScientificWorkflowRuns()[0].experimentId).toBe(experiment.id);
    expect(loadScientificRunEvidence()[0].conclusions[0]).toContain("Five units");
    expect(() => deleteScientificWorkflowDocument(workflow.id)).toThrow(/research links or runs/);
    expect(() => saveScientificWorkflowDocument({ ...workflow, projectId: "math3d:project:other" }))
      .toThrow(/cannot change Project/);
  });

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
