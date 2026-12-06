import { describe, expect, it } from "vitest";
import { buildScriptFromState, parseSceneScript } from "../components/ConstructionLabPanel";
import { evaluateConstructionGraph, evaluateProblemChecks } from "./problemGraph";
import { INCIRCLE_REFLECTION_ID, OLYMPIAD_PROBLEMS, olympiadAssumptionErrors, olympiadProblemFromScript } from "./olympiadProblems";

describe("Olympiad construction path", () => {
  it("reports every unknown object in construction and check references with source lines", () => {
    const source = OLYMPIAD_PROBLEMS[0].script.replace("as tangentP", "as tangentPd").replace("equal-distance A M M B", "equal-distance Aaaaa M M B");
    const parsed = parseSceneScript(source);
    expect(parsed.error).toContain("tangentP");
    expect(parsed.diagnostics?.some(entry => entry.message.includes("Aaaaa") && entry.line === source.split("\n").findIndex(line => line.includes("Aaaaa")) + 1)).toBe(true);
    expect(parsed.diagnostics?.filter(entry => entry.message.includes("tangentP")).length).toBeGreaterThan(1);
  });
  it("rejects a point used as a line in a check", () => {
    const parsed = parseSceneScript("point A 0 0 0\npoint B 2 0 0\nline A B as AB\ncheck perpendicular A AB");
    expect(parsed.error).toContain("Line 4"); expect(parsed.error).toContain("requires a line");
  });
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
