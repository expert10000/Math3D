import { describe, expect, it } from "vitest";
import { createScientificWorkflowDocument, createScientificWorkflowStoredRun,
  inspectScientificResult, MODULE_SCIENTIFIC_OPERATIONS, runScientificWorkflow,
  SCIENTIFIC_CAPABILITY_REGISTRY } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "./scientificOperationBindings";

const host = { environment: "browser" as const,
  implementations: Object.values(SCIENTIFIC_OPERATION_BINDINGS).map(binding => binding.implementationId) };

describe("saved scientific workflow results", () => {
  it.each(MODULE_SCIENTIFIC_OPERATIONS)("retains the bounded $id output under its operation identity", async operation => {
    const step = { id: "step1", operationId: operation.id,
      input: operation.inputSchema.example, parameters: {} };
    const run = await runScientificWorkflow({ steps: [step], host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS });
    const record = createScientificWorkflowStoredRun({ id: "run_fixture", title: operation.title,
      savedAt: "2026-11-29T00:00:00.000Z", steps: [step], run });
    expect(record.steps[0].output).toEqual(run.steps[0].output);
    expect(record.steps[0].result.capabilityIds).toEqual(
      SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(operation.id)?.capabilityIds);
    expect(inspectScientificResult(record.steps[0].result)?.artifacts[0].retained).toBe(true);
    expect(record.steps[0].result.sourceReference).toBe("workflow:run_fixture:step1");
  });

  it("rejects duplicate workflow steps and a stored output that violates its contract", () => {
    const step = { id: "step1", operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [0, 3, 4] }, parameters: {} };
    expect(() => createScientificWorkflowDocument({ id: "workflow1", title: "Distance",
      savedAt: "2026-11-29T00:00:00.000Z", steps: [step, step] })).toThrow(/unique steps/);
    expect(() => createScientificWorkflowStoredRun({ id: "run1", title: "Distance",
      savedAt: "2026-11-29T00:00:00.000Z", steps: [step],
      run: { steps: [{ id: "step1", operationId: step.operationId, output: { distance: "five" } }] },
    })).toThrow(/Output does not match/);
  });

  it("retains a registered scalar metric alongside a bounded result", async () => {
    const step = { id: "distance", operationId: "geometry.distance.euclidean",
      input: { first: [0, 0, 0], second: [0, 3, 4] }, parameters: {} };
    const run = await runScientificWorkflow({ steps: [step], host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS });
    const record = createScientificWorkflowStoredRun({ id: "run_distance", title: "Distance",
      savedAt: "2026-11-29T00:00:00.000Z", steps: [step], run });
    expect(record.steps[0].result.metrics).toEqual([
      { id: "metric.geometry.distance.euclidean.distance", value: 5, units: null },
    ]);
    expect(inspectScientificResult(record.steps[0].result)?.metrics[0].title)
      .toBe("3D Euclidean distance: distance");
  });

  it("retains a parametric Surface curvature run with its exact workflow input", async () => {
    const step = { id: "curvature", operationId: "surface.curvature.parametric",
      input: { surface: { kind: "parametric", expressions: { x: "u", y: "v", z: "0" },
        domain: { u: { min: -2, max: 2 }, v: { min: -2, max: 2 } },
        lengthUnit: "scene-unit", referencePresetId: "plane" } },
      parameters: { resolutionU: 3, resolutionV: 3 } };
    const run = await runScientificWorkflow({ steps: [step], host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS });
    const record = createScientificWorkflowStoredRun({ id: "run_plane", title: "Plane curvature",
      savedAt: "2026-11-29T00:00:00.000Z", steps: [step], run });
    expect(record.steps[0].result.operationId).toBe(step.operationId);
    expect((record.steps[0].output as { validation: { referenceStatus: string } })
      .validation.referenceStatus).toBe("passed");
  });
});
