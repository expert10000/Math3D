import { describe, expect, it } from "vitest";
import { planScientificWorkflowGraph, runScientificWorkflow } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "./scientificOperationBindings";

const host = { environment: "browser" as const,
  implementations: Object.values(SCIENTIFIC_OPERATION_BINDINGS).map(item => item.implementationId) };
const triangle = { mesh: { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] } };

describe("Scientific workflow execution", () => {
  it("connects verified operation outputs and checks each port", async () => {
    const result = await runScientificWorkflow({ host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS, steps: [
        { id: "first", operationId: "mesh.normals.compute", input: triangle, parameters: {} },
        { id: "second", operationId: "mesh.normals.compute",
          input: { mesh: { $from: "first" } }, parameters: {} },
      ] });
    expect((result.steps[1].output as { normals: number[] }).normals)
      .toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  });

  it("rejects missing bindings, forward references and incompatible ports", async () => {
    const first = { id: "first", operationId: "mesh.normals.compute",
      input: triangle, parameters: {} };
    await expect(runScientificWorkflow({ host: { ...host, implementations: [] },
      bindings: SCIENTIFIC_OPERATION_BINDINGS, steps: [first] }))
      .rejects.toThrow(/verified workflow binding/);
    await expect(runScientificWorkflow({ host, bindings: SCIENTIFIC_OPERATION_BINDINGS,
      steps: [{ ...first, input: { mesh: { $from: "later" } } }] }))
      .rejects.toThrow(/has not run/);
    await expect(runScientificWorkflow({ host, bindings: SCIENTIFIC_OPERATION_BINDINGS,
      steps: [first, { id: "second", operationId: "mesh.normals.compute",
        input: { mesh: { $from: "first", path: "normals" } }, parameters: {} }] }))
      .rejects.toThrow(/input contract/);
  });

  it("plans and runs fan-out and a two-input join regardless of display order", async () => {
    const steps = [
      { id: "join", operationId: "graph2d.extrema.quadratic",
        input: { a: { $from: "left", path: "discriminant" },
          b: { $from: "right", path: "discriminant" }, c: 0 }, parameters: {} },
      { id: "right", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "source", path: "distance" }, b: 0, c: -10 }, parameters: {} },
      { id: "left", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "source", path: "distance" }, b: 0, c: -5 }, parameters: {} },
      { id: "source", operationId: "geometry.distance.euclidean",
        input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} },
    ];
    const graph = planScientificWorkflowGraph(steps);
    expect(graph.steps.map(step => step.id)).toEqual(["source", "right", "left", "join"]);
    expect(graph.levels).toEqual({ source: 0, right: 1, left: 1, join: 2 });
    expect(graph.edges).toHaveLength(4);
    const run = await runScientificWorkflow({ host, bindings: SCIENTIFIC_OPERATION_BINDINGS, steps });
    expect(run.steps.at(-1)?.output).toMatchObject({ x: -1, y: -100 });
    expect(run.steps[1].resolvedInput).toMatchObject({ a: 5 });
  });

  it("rejects cycles before running any node", () => {
    expect(() => planScientificWorkflowGraph([
      { id: "a", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "b", path: "discriminant" }, b: 0, c: -1 }, parameters: {} },
      { id: "b", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "a", path: "discriminant" }, b: 0, c: -1 }, parameters: {} },
    ])).toThrow(/cycle/);
  });
});
