import { expect, test } from "vitest";
import { registerJourney, refinementJourney, startVisits, visit, readVisits, type Task } from "./nativeRegistry";

const [body, patch, analysis] = refinementJourney.steps;
const allowed = refinementJourney.steps.map(s => s.task);
test("registered task contracts reject cycles, missing capabilities, duplicate ids and incompatible ports", () => {
  expect(() => registerJourney("test", 1, [patch, body], allowed)).toThrow("mesh.body");
  expect(() => registerJourney("test", 1, [body, body], allowed)).toThrow("duplicate");
  expect(() => registerJourney("test", 1, [body], [])).toThrow("geometry.inspect");
  expect(() => registerJourney("test", 1, [body, { ...analysis, inputs: { mesh: "geometry.body" } }], allowed))
    .toThrow("analysis.mesh");
  const graph = { id: "graph", task: "graph.curvature", label: "Plot", inputs: { values: "analysis.quality" } } as const;
  const tasks: Task[] = [...allowed, graph.task];
  expect(() => registerJourney("test", 1, [body, patch, analysis, graph], tasks)).toThrow("1/u");
  expect(registerJourney("test", 1, [body, patch, analysis, { ...graph, inputs: { values: "analysis.curvature" } }], tasks)
    .digest).not.toBe(refinementJourney.digest);
});
test("back and forward do not replay edits, diverging navigation truncates only forward visits", () => {
  const a = visit(visit(startVisits("geometry"), "mesh"), "analysis");
  const back = visit(a, "mesh", -1);
  expect(visit(back, "analysis", 1)).toEqual(a);
  expect(visit(back, "geometry").path).toEqual(["geometry", "mesh", "geometry"]);
  expect(() => visit(back, "geometry", 1)).toThrow();
  expect(() => readVisits(a, "mesh")).toThrow();
  let h = a;
  for (let i = 0; i < 100; i++) h = visit(h, i % 2 ? "mesh" : "geometry");
  expect(readVisits(h, "mesh").path).toHaveLength(32);
});
