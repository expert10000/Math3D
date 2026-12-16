import { describe, expect, it } from "vitest";
import { checkExperimentAnswer, initialExperimentValues, readExperiment, readExperimentFile, runExperiment } from "@math3d/core";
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
});
