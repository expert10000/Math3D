import { describe, expect, it } from "vitest";
import { catenoidScientificJourney, createScientificExperiment, createScientificJourneyDocument,
  createScientificRunEvidence, createScientificSubflowDocument, createScientificWorkflowDocument,
  createScientificWorkflowStoredRun, instantiateScientificSubflow, runScientificWorkflow } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "./scientificOperationBindings";

const savedAt = "2026-11-29T00:00:00.000Z";
const projectId = "math3d:project:research";
const step = { id: "distance", operationId: "geometry.distance.euclidean",
  input: { first: [0, 0, 0], second: [0, 3, 4] }, parameters: {} };

describe("scientific research hierarchy", () => {
  it("keeps manual Journey stages separate from an executable workflow stage", () => {
    const base = catenoidScientificJourney(projectId);
    expect(base.stages.every(stage => stage.kind === "manual")).toBe(true);
    const workflow = createScientificWorkflowDocument({ id: "workflow1", title: "Measure distance",
      savedAt, projectId, journeyId: base.id, steps: [step] });
    const journey = createScientificJourneyDocument({ ...base, stages: [...base.stages,
      { id: "measure", title: "Measurement", kind: "workflow", workflowId: workflow.id,
        instructions: "Run and inspect the measurement." }] }, [workflow]);
    expect(journey.stages.at(-1)?.workflowId).toBe(workflow.id);
    expect(() => createScientificJourneyDocument(journey, [{ ...workflow,
      projectId: "math3d:project:other" }])).toThrow(/not saved in this Project/);
    expect(() => createScientificJourneyDocument({ ...journey,
      stages: [...journey.stages, { id: "approve", title: "Approve", kind: "approval",
        instructions: "Interpret the result and approve the conclusion." }] }, [workflow])).not.toThrow();
  });

  it("instantiates reusable subflows with separate node identities and internal references", () => {
    const group = createScientificSubflowDocument({ schemaVersion: 1, id: "distance_pair",
      title: "Distance pair", steps: [step, { ...step, id: "second",
        input: { first: { $from: "distance", path: "distance" }, second: [1, 0, 0] } }] });
    const first = instantiateScientificSubflow(group, "first");
    const second = instantiateScientificSubflow(group, "second", first.map(item => item.id));
    expect((first[1].input as { first: { $from: string } }).first.$from).toBe("first_distance");
    expect(second[0].id).toBe("second_distance");
    expect(first[0].groupId).toBe("Distance pair");
    expect(() => instantiateScientificSubflow(group, "first", first.map(item => item.id)))
      .toThrow(/conflicts/);
    expect(() => createScientificSubflowDocument({ ...group, steps: [{ ...step,
      input: { first: { $from: "outside" }, second: [0, 0, 0] } }] }))
      .toThrow(/has not run or does not exist/);
    expect(() => createScientificSubflowDocument({ ...group, steps: [
      { ...step, sourceReference: "geometry:point-pair@2" }] }))
      .toThrow(/Clear captured workspace sources/);
  });

  it("binds experiment, run, artifact, provenance and bounded evidence to one owner", async () => {
    const workflow = createScientificWorkflowDocument({ id: "workflow1", title: "Distance",
      savedAt, projectId, journeyId: "journey1", steps: [step] });
    const experiment = createScientificExperiment({ schemaVersion: 1, id: "experiment1",
      workflowId: workflow.id, projectId, journeyId: workflow.journeyId, title: "Baseline",
      savedAt, steps: [step] }, workflow);
    const executed = await runScientificWorkflow({ steps: experiment.steps,
      host: { environment: "browser", implementations: Object.values(SCIENTIFIC_OPERATION_BINDINGS)
        .map(binding => binding.implementationId) }, bindings: SCIENTIFIC_OPERATION_BINDINGS });
    const run = createScientificWorkflowStoredRun({ id: "run1", title: "Distance", savedAt,
      steps: experiment.steps, run: executed, workflowId: workflow.id,
      experimentId: experiment.id, projectId, journeyId: workflow.journeyId });
    const evidence = createScientificRunEvidence(run, experiment, {
      validation: [{ id: "contract", status: "passed", detail: "Output schema matched." }],
      conclusions: ["The bounded fixture measures five units."],
    });
    expect(run.steps[0].result.artifacts[0].retained).toBe(true);
    expect(evidence.provenance[0].operationId).toBe(step.operationId);
    expect(evidence.validation[0].status).toBe("passed");
    expect(evidence.conclusions).toHaveLength(1);
    expect(() => createScientificRunEvidence({ ...run, experimentId: "other" }, experiment))
      .toThrow(/does not belong/);
  });
});
