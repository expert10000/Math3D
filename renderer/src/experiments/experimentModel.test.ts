import { describe, expect, it } from "vitest";
import { checkExperimentAnswer, initialExperimentValues, newExperiment, qualifyExperimentScene, readExperiment, readExperimentFile, runExperiment, structuralHash } from "@math3d/core";
import { experimentTemplates } from "./experimentTemplates";

describe("Mathematical experiments", () => {
  it.each(experimentTemplates.map(template => [template.title, template] as const))("runs the %s starter as a portable definition", (_, template) => {
    const experiment = readExperiment(JSON.parse(JSON.stringify(template)));
    const results = runExperiment(experiment, initialExperimentValues(experiment));
    expect(results.rows.length).toBeGreaterThan(0);
    expect(results.points.some(row => row.values.some(value => value !== null))).toBe(true);
    expect(results.calculations.every(row => row.value !== null)).toBe(true);
    expect(results.iterates.every(row => row.x !== null)).toBe(true);
  });

  it("reproduces a run from its definition and control values", () => {
    const template = readExperiment(experimentTemplates[0]);
    const values = { a: 1.5, h: .15, tangent: 0 };
    const original = runExperiment(template, values);
    const restored = readExperimentFile({ format: "math3d-experiment-run", version: 1, experiment: template, values, results: { forged: true } });
    expect(runExperiment(restored.experiment, restored.values)).toEqual(original);
    expect(original.curves).toEqual(["Function", "Secant"]);
    expect(original.calculations.map(result => result.value)).toEqual([3.15, 3]);
    expect(checkExperimentAnswer(template.exercises[0], "6/2", values)).toBe("correct");
    expect(checkExperimentAnswer(template.exercises[0], "2", values)).toBe("incorrect");
    expect(checkExperimentAnswer(template.exercises[0], "1/0", values)).toBe("undefined");
  });

  it("rejects unbound formulas and invalid imported control values", () => {
    const experiment = experimentTemplates[0];
    expect(() => readExperiment({ ...experiment, actions: [{ label: "Bad button", target: "h", expression: "unexpected" }] })).toThrow();
    expect(() => readExperimentFile({ format: "math3d-experiment-run", version: 1, experiment, values: { a: 0, h: 1, tangent: 2 } })).toThrow();
  });

  it("preserves the linked scene revision and qualifies both identity fields on replay", () => {
    const source = { revision: 1, structuralHash: structuralHash({ width: 2, height: 3, depth: 4 }) };
    const scene = { projectId: "box-project", documentId: "box-scene", label: "Box scene", source };
    const experiment = readExperiment({ ...newExperiment(), scene,
      calculations: [{ kind: "value", label: "Box volume", expression: "2*3*4", from: "0", to: "" }] });
    const reopened = readExperimentFile(JSON.parse(JSON.stringify({
      format: "math3d-experiment-run", version: 1, experiment, values: {},
    })));
    expect(reopened.experiment.scene).toEqual(scene);
    expect(qualifyExperimentScene(reopened.experiment.scene!, scene)).toEqual({ status: "current", canOpen: true });
    expect(qualifyExperimentScene(scene, { ...scene, source: { ...source, revision: 2 } })).toEqual({ status: "stale", canOpen: false });
    expect(qualifyExperimentScene(scene, { ...scene, source: { ...source, structuralHash: structuralHash({ width: 5 }) } }))
      .toEqual({ status: "stale", canOpen: false });
    expect(qualifyExperimentScene(scene, { ...scene, projectId: "a-different-project" })).toEqual({ status: "unavailable", canOpen: false });
    expect(runExperiment(reopened.experiment, reopened.values).calculations[0]?.value).toBe(24);
  });

  it("runs a legacy link as unverified and rejects partial source metadata", () => {
    const scene = { projectId: "box-project", documentId: "box-scene", label: "Box scene" };
    const legacy = { format: "math3d-experiment-run", version: 1, experiment: { ...newExperiment(), scene }, values: {} };
    const { experiment } = readExperimentFile(legacy);
    expect(experiment.scene).toEqual(scene);
    expect(qualifyExperimentScene(scene, scene)).toEqual({ status: "unverified", canOpen: true });
    expect(qualifyExperimentScene(scene, { ...scene, source: { revision: 1, structuralHash: structuralHash(24) } }))
      .toEqual({ status: "unverified", canOpen: false });
    expect(() => readExperiment({ ...experiment, scene: { ...scene, source: { revision: 1 } } })).toThrow(/structural hash/);
    expect(() => readExperiment({ ...experiment, scene: { ...scene, source: { revision: 0, structuralHash: structuralHash(24) } } }))
      .toThrow(/Scene revision/);
  });
});
