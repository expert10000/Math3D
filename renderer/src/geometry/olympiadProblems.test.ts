import { describe, expect, it } from "vitest";
import { buildScriptFromState, parseSceneScript } from "../components/ConstructionLabPanel";
import { evaluateConstructionGraph, evaluateProblemChecks } from "./problemGraph";
import { INCIRCLE_REFLECTION_ID, OLYMPIAD_PROBLEMS, olympiadAssumptionErrors, olympiadProblemFromScript } from "./olympiadProblems";

describe("Olympiad construction path", () => {
  it.each(OLYMPIAD_PROBLEMS)("runs and round trips $title with its task identity", problem => {
    const parsed = parseSceneScript(problem.script);
    expect(parsed.error).toBeNull();
    const solved = evaluateConstructionGraph(parsed.nodes, parsed.constraints);
    expect(solved.errors).toEqual([]);
    expect(olympiadAssumptionErrors(problem.id, solved.points)).toEqual([]);
    expect(evaluateProblemChecks(solved, parsed.checks).every(check => check.status === "ok")).toBe(true);
    const source = buildScriptFromState(parsed.nodes, parsed.checks, parsed.constraints, problem.id);
    expect(olympiadProblemFromScript(source)).toBe(problem.id);
  });
  it("keeps reflected points dependent when a triangle vertex moves", () => {
    const problem = OLYMPIAD_PROBLEMS.find(entry => entry.id === INCIRCLE_REFLECTION_ID)!;
    const parsed = parseSceneScript(problem.script);
    const first = evaluateConstructionGraph(parsed.nodes);
    const nodes = parsed.nodes.map(node => node.id === "A" && node.type === "freePoint" ? { ...node, point: { x: -.2, y: 1.6, z: 0 } } : node);
    const moved = evaluateConstructionGraph(nodes);
    expect(moved.errors).toEqual([]);
    expect(moved.points.Bp).not.toEqual(first.points.Bp);
    expect(olympiadAssumptionErrors(problem.id, moved.points)).toEqual([]);
    expect(evaluateProblemChecks(moved, parsed.checks).every(check => check.status === "ok")).toBe(true);
  });
  it("explains invalid assumptions instead of claiming evidence for an invalid triangle", () => {
    expect(olympiadAssumptionErrors(INCIRCLE_REFLECTION_ID, { A: { x: 0, y: 0, z: 0 }, B: { x: -1, y: 0, z: 0 }, C: { x: 1, y: 0, z: 0 } }).join(" ")).toContain("nondegenerate");
  });
});
