import { describe, expect, it } from "vitest";
import { createGeometryDocument } from "@math3d/core";
import { buildScriptFromState, parseSceneScript } from "../components/ConstructionLabPanel";
import { createDynamicConstruction } from "./dynamicConstructionExamples";
import { GeometryDocumentAdapter } from "./geometryDocumentAdapter";
import { geometryDocumentScratchGraph, replaceGeometryScratchGraph, type ScratchConstructionGraph } from "./geometryCommandBridge";
import { evaluateConstructionGraph, type ConstructionNode } from "./problemGraph";
import { distanceVec3 } from "./vec";
import { distancePointToLine } from "./analysis";

const point = (id: string, x: number, y: number): ConstructionNode =>
  ({ id, type: "freePoint", point: { x, y, z: 0 } });

describe("dependent Scratch constructions", () => {
  it("recomputes triangle relationships and preserves their IDs through a Geometry transaction", () => {
    const construction = createDynamicConstruction(["A", "B", "C"]);
    construction.triangle("A", "B", "C");
    const initial = [point("A", 0, 0), point("B", 4, 0), point("C", 0, 3), ...construction.nodes];
    const moved = [point("A", 0, 1), ...initial.slice(1)];
    const solve = evaluateConstructionGraph(initial);
    expect(solve.errors).toEqual([]);
    expect(solve.points.O).toMatchObject({ x: 2, y: 1.5, z: 0 });
    expect(solve.points.I.x).toBeCloseTo(1);
    expect(solve.points.I.y).toBeCloseTo(1);
    expect(solve.points.H).toMatchObject({ x: 0, y: 0, z: 0 });
    expect(distancePointToLine(solve.points.H, solve.lines.Euler)).toBeCloseTo(0);
    expect(solve.circles.NinePoint.radius).toBeCloseTo(1.25);
    expect(evaluateConstructionGraph([point("A", 0, 0), point("B", 4, 0), point("C", 2, 0), ...construction.nodes]).errors).toHaveLength(5);

    const graph = (nodes: ConstructionNode[]): ScratchConstructionGraph => JSON.parse(JSON.stringify({
      nodes, constraints: [], checkDefs: [], selectedNodeId: "A", scriptText: buildScriptFromState(nodes, []),
    }));
    const history = new GeometryDocumentAdapter(createGeometryDocument({ source: {
      geometry: null, objects: [], constructions: [], surfaces: [], relationships: [], parameters: {},
      extensions: { "math3d.geometry.scratch.v1": JSON.parse(JSON.stringify(graph(initial))) },
    } }));
    replaceGeometryScratchGraph(history, graph(moved));
    const currentPoint = () => {
      const current = geometryDocumentScratchGraph(history);
      if (!current.ok) throw Error("Scratch graph missing");
      return evaluateConstructionGraph(current.graph.nodes as unknown as ConstructionNode[]).points.O;
    };
    expect(currentPoint()).toMatchObject({ id: "O", x: 2.375, y: 2 });
    history.undo();
    expect(currentPoint()).toEqual(solve.points.O);
    history.redo();
    expect(currentPoint()).toMatchObject({ id: "O", x: 2.375, y: 2 });
  });

  it.each([0.6, 1, 1.5])("samples the focus-directrix definition at eccentricity %s", (eccentricity) => {
    const construction = createDynamicConstruction([]);
    const id = construction.conicExample(eccentricity);
    const solved = evaluateConstructionGraph(construction.nodes);
    expect(solved.errors).toEqual([]);
    expect(solved.paths[id].filter(Boolean).length).toBeGreaterThan(120);
    for (const sample of solved.paths[id]) {
      if (!sample) continue;
      expect(distanceVec3(sample, solved.points.F) / distancePointToLine(sample, solved.lines.Directrix)).toBeCloseTo(eccentricity, 9);
    }
    if (eccentricity > 1) expect(solved.paths[id][64]).toBeNull();
  });

  it("evaluates planar point transformations and reports a projective pole", () => {
    const construction = createDynamicConstruction(["A", "P", "L"]);
    const source = construction.dynamic("Rotation", undefined, { kind: "transform", operation: "rotation", point: "P", pivot: "A", amount: 90 });
    construction.dynamic("Reflection", undefined, { kind: "transform", operation: "reflection", point: source, axis: "L" });
    construction.dynamic("Scaling", undefined, { kind: "transform", operation: "scaling", point: "P", pivot: "A", amount: 2 });
    construction.dynamic("Affine", undefined, { kind: "transform", operation: "affine", point: "P", matrix: [1, 1, 2, 0, 2, 3, 0, 0, 1] });
    construction.dynamic("Projective", undefined, { kind: "transform", operation: "projective", point: "P", matrix: [1, 0, 0, 0, 1, 0, 1, 0, -2] });
    const solve = evaluateConstructionGraph([
      point("A", 0, 0), point("P", 2, 1),
      { id: "L", type: "lineFromPointDir", point: "A", direction: { x: 1, y: 0, z: 0 } },
      ...construction.nodes,
    ]);
    expect(solve.points.Rotation.x).toBeCloseTo(-1);
    expect(solve.points.Rotation.y).toBeCloseTo(2);
    expect(solve.points.Reflection.y).toBeCloseTo(-2);
    expect(solve.points.Scaling).toMatchObject({ x: 4, y: 2 });
    expect(solve.points.Affine).toMatchObject({ x: 5, y: 5 });
    expect(solve.errors).toEqual(["[Projective] The projective image lies at infinity."]);
  });

  it("round-trips an envelope and linkage through the construction script", () => {
    const envelope = createDynamicConstruction([]);
    envelope.envelopeExample();
    const linkage = createDynamicConstruction(envelope.nodes.map((node) => node.id));
    const driver = linkage.linkageExample();
    const parsed = parseSceneScript(buildScriptFromState([...envelope.nodes, ...linkage.nodes], []));
    expect(parsed.error).toBeNull();
    expect(parsed.diagnostics ?? []).toEqual([]);
    const solved = evaluateConstructionGraph(parsed.nodes);
    expect(solved.errors).toEqual([]);
    expect(solved.paths.Envelope.filter(Boolean)).toHaveLength(128);
    expect(solved.paths.Envelope[64]).toMatchObject({ z: 0 });
    expect(solved.paths.Envelope[64]?.x).toBeCloseTo(-1, 1);
    expect(solved.paths.Envelope[64]?.y).toBeCloseTo(-1, 1);
    expect(solved.paths.Locus.filter(Boolean)).toHaveLength(129);
    expect(distanceVec3(solved.points[driver], solved.points.Hinge)).toBeCloseTo(2.8);
    expect(distanceVec3(solved.points.RockerPivot, solved.points.Hinge)).toBeCloseTo(2.2);
  });

  it.each(["cycloid", "epicycloid"] as const)("recomputes the %s locus after a guide edit", (operation) => {
    const construction = createDynamicConstruction([]);
    const driver = construction.curveExample(operation);
    const initial = evaluateConstructionGraph(construction.nodes);
    const changed = evaluateConstructionGraph(construction.nodes.map((node) => node.id === "Guide"
      ? point("Guide", node.type === "freePoint" ? node.point.x + 0.4 : 0, 0)
      : node));
    expect(initial.errors).toEqual([]);
    expect(changed.errors).toEqual([]);
    expect(initial.paths.Locus).toHaveLength(129);
    expect(changed.paths.Locus[32]).not.toEqual(initial.paths.Locus[32]);
    expect(changed.points[driver].id).toBe(driver);
  });
});
