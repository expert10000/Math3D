import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConstructionLabPanel, buildScriptFromState, parseSceneScript } from "../components/ConstructionLabPanel";
import { constructionDiagramSvg } from "./constructionDiagramSvg";
import { createOm78Construction, om78AssumptionErrors, om78DiagramScene, OM78_SCRIPT, OM78_TASK_ID } from "./om78MidpointTangents";
import { buildPointLabelSet, evaluateConstructionGraph, evaluateProblemChecks, type ConstructionNode } from "./problemGraph";

const move = (nodes: ConstructionNode[], coords: Record<string, [number, number, number?]>) => nodes.map(node =>
  node.type === "freePoint" && coords[node.id] ? { ...node, point: { x: coords[node.id][0], y: coords[node.id][1], z: coords[node.id][2] ?? 0 } } : node);

describe("OM78 problem 2", () => {
  it.each([
    { A: [0, 2], B: [-1, 0], C: [3, 0] },
    { A: [0, 0], B: [2, 0], C: [1, 4] },
    { A: [0, 0], B: [1, 0], C: [-3, 2] },
    { A: [0, 0], B: [-2, 0], C: [-1, -4] },
    { A: [12, 9], B: [16, 9], C: [14, 17] },
  ] as Record<string, [number, number]>[])("recomputes midpoints, tangents and the goal for triangle %j", coords => {
    const task = createOm78Construction();
    const solved = evaluateConstructionGraph(move(task.nodes, coords));
    expect(solved.errors).toEqual([]);
    expect(om78AssumptionErrors(solved.points)).toEqual([]);
    expect(solved.points.P).not.toEqual(solved.points.C);
    expect(evaluateProblemChecks(solved, task.checkDefs).every(check => check.status === "ok")).toBe(true);
    const { A, B, C, M, N } = solved.points;
    expect(M.x).toBeCloseTo((A.x + B.x) / 2, 10);
    expect(N.y).toBeCloseTo((A.y + C.y) / 2, 10);
    // The target equality is checked after construction, with no equal-length constraint.
    expect(task.nodes.find(n => n.id === "Q")?.type).toBe("lineLineIntersection");
  });

  it("rejects collinear, equal-side, reversed-side and nonplanar inputs", () => {
    for (const coords of [
      { A: [0, 0], B: [1, 0], C: [2, 0] },
      { A: [0, 1], B: [-1, 0], C: [1, 0] },
      { A: [0, 0], B: [4, 0], C: [1, 2] },
      { A: [0, 0, 1], B: [1, 0], C: [2, 2] },
    ] as Record<string, [number, number, number?]>[]) {
      expect(om78AssumptionErrors(evaluateConstructionGraph(move(createOm78Construction().nodes, coords)).points).length).toBeGreaterThan(0);
    }
  });

  it("does not invent a distinct second intersection when a line is tangent", () => {
    const solved = evaluateConstructionGraph([
      { id: "O", type: "freePoint", point: { x: 0, y: 0, z: 0 } },
      { id: "C", type: "freePoint", point: { x: 0, y: 1, z: 0 } },
      { id: "Omega", type: "circleCenterPoint", center: "O", point: "C" },
      { id: "tangent", type: "lineFromPointDir", point: "C", direction: { x: 1, y: 0, z: 0 } },
      { id: "P", type: "lineCircleIntersection", line: "tangent", circle: "Omega", choice: { mode: "otherThan", point: "C" } },
    ]);
    expect(solved.points.P).toBeUndefined();
    expect(solved.errors.join(" ")).toContain("Failed to choose");
  });

  it("round-trips the editable graph and the task marker through the scene script", () => {
    const task = createOm78Construction();
    const edited = move(task.nodes, { A: [0.4, 2.3] });
    for (const script of [OM78_SCRIPT, buildScriptFromState(edited, task.checkDefs, [], OM78_TASK_ID)]) {
      const parsed = parseSceneScript(script);
      expect(parsed.error).toBeNull();
      expect(script).toContain("# task: om78-2");
      expect(parsed.constraints).toEqual([]);
      const solved = evaluateConstructionGraph(parsed.nodes);
      expect(solved.errors).toEqual([]);
      expect(evaluateProblemChecks(solved, parsed.checks).every(check => check.status === "ok")).toBe(true);
      expect(solved.points.P.x).not.toBeCloseTo(solved.points.C.x, 6);
    }
  });

  it("shows the correct task after restoring a saved seed and withholds checks outside the assumptions", () => {
    const task = createOm78Construction();
    const render = (nodes = task.nodes) => renderToStaticMarkup(<ConstructionLabPanel onChange={() => {}}
      workspaceTab="task" seed={{ ...task, nodes, taskId: OM78_TASK_ID, scriptText: OM78_SCRIPT }} />);
    expect(render()).toContain("AB &lt; AC. AQ =");
    expect(render()).toContain("Export diagram SVG");
    expect(render(move(task.nodes, { B: [-10, 0] }))).toContain("The problem requires AB &lt; AC");
    expect(render(move(task.nodes, { A: [0, 0] }))).toContain("must be nondegenerate");
  });

  it("exports finite, labelled vector geometry reflecting the current construction", () => {
    const task = createOm78Construction();
    const initial = evaluateConstructionGraph(task.nodes);
    const changed = evaluateConstructionGraph(move(task.nodes, { A: [0.7, 2.3] }));
    const svg = constructionDiagramSvg(om78DiagramScene(initial), "OM78 <2> & diagram");
    expect(svg).toContain("OM78 &lt;2&gt; &amp; diagram");
    for (const point of ["A", "B", "C", "M", "N", "P", "Q"]) expect(svg).toContain(`>${point}</text>`);
    expect(svg).not.toContain(">O</text>");
    expect(svg).not.toMatch(/NaN|Infinity|undefined/);
    expect(svg).not.toEqual(constructionDiagramSvg(om78DiagramScene(changed), "OM78 <2> & diagram"));
    expect(() => constructionDiagramSvg({}, "Empty")).toThrow("no finite geometry");
    expect(() => constructionDiagramSvg({ points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 }] }, "3D")).toThrow("XY-plane");
  });

  it("shows every visible construction point with a readable offset label", () => {
    const scene = om78DiagramScene(evaluateConstructionGraph(createOm78Construction().nodes));
    const labelSet = buildPointLabelSet(Object.fromEntries((scene.points ?? []).map(point => [point.id!, point])),
      { size: 4.5, offset: 0.18 });
    expect(labelSet?.[0].labels.map(label => label.text).sort()).toEqual(["A", "B", "C", "M", "N", "P", "Q"]);
    expect(labelSet?.[0]).toMatchObject({ size: 4.5, backgroundColor: 0xfff7dc, borderColor: 0x334155 });
    const a = scene.points?.find(point => point.id === "A");
    const aLabel = labelSet?.[0].labels.find(label => label.text === "A");
    expect(aLabel!.position.x).toBeGreaterThan(a!.x);
    expect(aLabel!.position.y).toBeGreaterThan(a!.y);
    expect(aLabel!.position.x - a!.x).toBeCloseTo(0.18);
  });

  it("exposes a live script after moving a point while retaining the editable draft", () => {
    const task = createOm78Construction();
    const html = renderToStaticMarkup(<ConstructionLabPanel onChange={() => {}} workspaceTab="script"
      seed={{ ...task, nodes: move(task.nodes, { A: [0.4, 2.3] }), taskId: OM78_TASK_ID, scriptText: OM78_SCRIPT }} />);
    const liveScript = html.match(/aria-label="Current scene script"[^>]*>([\s\S]*?)<\/textarea>/)?.[1];
    expect(liveScript).toContain("point A 0.4 2.3 0");
    expect(liveScript).toContain("# task: om78-2");
    expect(html).toContain("Scene script editor");
    expect(html).toContain("Run script");
    expect(html.indexOf('aria-label="Editable scene script draft"')).toBeLessThan(html.indexOf('aria-label="Current scene script"'));
  });
});
