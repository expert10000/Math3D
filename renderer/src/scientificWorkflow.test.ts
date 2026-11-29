import { describe, expect, it } from "vitest";
import { planScientificWorkflowGraph, preflightScientificWorkflow,
  runScientificWorkflow, selectScientificWorkflowSteps,
  type ScientificWorkflowRun } from "@math3d/core";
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

  it("selects a node, its downstream branch, and required prerequisites", () => {
    const steps = [
      { id: "join", operationId: "graph2d.extrema.quadratic",
        input: { a: { $from: "left", path: "discriminant" },
          b: { $from: "right", path: "discriminant" }, c: 0 }, parameters: {} },
      { id: "left", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "source", path: "distance" }, b: 0, c: -1 }, parameters: {} },
      { id: "right", operationId: "graph2d.roots.quadratic",
        input: { a: 1, b: 0, c: -2 }, parameters: {} },
      { id: "source", operationId: "geometry.distance.euclidean",
        input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} },
    ];
    const graph = planScientificWorkflowGraph(steps);
    expect(selectScientificWorkflowSteps(graph, "selected", "left").map(step => step.id))
      .toEqual(["source", "left"]);
    expect(selectScientificWorkflowSteps(graph, "downstream", "left").map(step => step.id))
      .toEqual(["right", "source", "left", "join"]);
    const report = preflightScientificWorkflow({ steps, host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS });
    expect(report.checks.filter(check => check.status === "ready").map(check => check.id))
      .toEqual(["right", "source"]);
    expect(() => preflightScientificWorkflow({ steps: [{ ...steps[3],
      input: { first: "invalid", second: [3, 4, 0] } }], host,
    bindings: SCIENTIFIC_OPERATION_BINDINGS })).toThrow(/input contract/);
  });

  it("reuses only exact deterministic outputs and recomputes affected descendants", async () => {
    const steps = [
      { id: "root", operationId: "geometry.distance.euclidean",
        input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} },
      { id: "dependent", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "root", path: "distance" }, b: 0, c: -1 }, parameters: {} },
      { id: "independent", operationId: "graph2d.roots.quadratic",
        input: { a: 1, b: 0, c: -2 }, parameters: {} },
    ];
    const counts: Record<string, number> = {};
    const bindings = Object.fromEntries(Object.entries(SCIENTIFIC_OPERATION_BINDINGS).map(([id, binding]) =>
      [id, { ...binding, execute: async (input: unknown, parameters: unknown) => {
        counts[id] = (counts[id] ?? 0) + 1;
        return binding.execute(input, parameters);
      } }]));
    const first = await runScientificWorkflow({ steps, host, bindings });
    const second = await runScientificWorkflow({ steps, host, bindings,
      options: { previousRun: first, skipUnchanged: true } });
    expect(second.steps.every(step => step.reused)).toBe(true);
    expect(counts).toEqual({ "geometry.distance.euclidean": 1, "graph2d.roots.quadratic": 2 });
    const selected = await runScientificWorkflow({ steps, host, bindings,
      options: { previousRun: first, mode: "selected", selectedId: "dependent" } });
    expect(selected.steps.map(step => [step.id, step.reused]))
      .toEqual([["root", true], ["dependent", false]]);
    const downstream = await runScientificWorkflow({ steps, host, bindings,
      options: { previousRun: first, mode: "downstream", selectedId: "root" } });
    expect(downstream.steps.map(step => [step.id, step.reused]))
      .toEqual([["root", false], ["dependent", false]]);
    const altered = [{ ...steps[0], input: { first: [0, 0, 0], second: [6, 8, 0] } },
      ...steps.slice(1)];
    const third = await runScientificWorkflow({ steps: altered, host, bindings,
      options: { previousRun: first, mode: "missing" } });
    expect(third.steps.map(step => [step.id, step.reused])).toEqual([
      ["root", false], ["independent", true], ["dependent", false],
    ]);
    expect(counts).toEqual({ "geometry.distance.euclidean": 3, "graph2d.roots.quadratic": 5 });
  });

  it("resumes from completed nodes after a failed operation", async () => {
    const steps = [
      { id: "root", operationId: "geometry.distance.euclidean",
        input: { first: [0, 0, 0], second: [3, 4, 0] }, parameters: {} },
      { id: "next", operationId: "graph2d.roots.quadratic",
        input: { a: { $from: "root", path: "distance" }, b: 0, c: -1 }, parameters: {} },
    ];
    let checkpoint: ScientificWorkflowRun | null = null;
    const failing = { ...SCIENTIFIC_OPERATION_BINDINGS,
      "graph2d.roots.quadratic": { ...SCIENTIFIC_OPERATION_BINDINGS["graph2d.roots.quadratic"],
        execute: () => { throw new Error("interrupted"); } } };
    await expect(runScientificWorkflow({ steps, host, bindings: failing,
      options: { onStep: run => { checkpoint = run; } } })).rejects.toThrow("interrupted");
    expect(checkpoint?.steps.map(step => step.id)).toEqual(["root"]);
    const resumed = await runScientificWorkflow({ steps, host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS,
      options: { mode: "missing", previousRun: checkpoint } });
    expect(resumed.steps.map(step => [step.id, step.reused])).toEqual([
      ["root", true], ["next", false],
    ]);
  });
});
