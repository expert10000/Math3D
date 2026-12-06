import { describe, expect, it } from "vitest";
import { parseSceneScript } from "../components/ConstructionLabPanel";
import { evaluateConstructionGraph, evaluateProblemChecks } from "./problemGraph";
import { OLYMPIAD_ARC_SCRIPT } from "./olympiadProblems";
import { constructionDiagramScene, constructionLineDisplaySegment } from "./constructionDiagramScene";
import { constructionDiagramSvg } from "./constructionDiagramSvg";
import type { Point3, Segment3 } from "./types";

const contains = (segment: Segment3, point: Point3, tolerance = 1e-7) => {
  const dx = segment.b.x - segment.a.x, dy = segment.b.y - segment.a.y, dz = segment.b.z - segment.a.z;
  const t = ((point.x - segment.a.x) * dx + (point.y - segment.a.y) * dy + (point.z - segment.a.z) * dz) / (dx * dx + dy * dy + dz * dz);
  return t > 0 && t < 1 && Math.hypot(segment.a.x + t * dx - point.x, segment.a.y + t * dy - point.y, segment.a.z + t * dz - point.z) < tolerance;
};

describe("Olympiad construction line presentation", () => {
  const parsed = parseSceneScript(OLYMPIAD_ARC_SCRIPT);
  const solved = evaluateConstructionGraph(parsed.nodes, parsed.constraints);

  it("draws the perpendicular bisector continuously through X, beyond the old fragment", () => {
    expect(solved.errors).toEqual([]);
    const line = solved.lines.bisPQ, x = solved.points.X;
    const distanceToX = Math.hypot(x.x - line.origin.x, x.y - line.origin.y, x.z - line.origin.z);
    expect(distanceToX).toBeGreaterThan(line.length! / 2);
    const original = JSON.stringify(solved);
    const display = constructionDiagramScene(solved.scene);
    const bisector = display.segments!.find(segment => segment.color === line.color)!;
    expect(contains(bisector, x)).toBe(true);
    expect(contains(bisector, line.origin)).toBe(true);
    expect(JSON.stringify(solved)).toEqual(original);
    expect(evaluateProblemChecks(solved, parsed.checks).every(check => check.status === "ok")).toBe(true);
  });

  it("joins the triangle vertices, distant P/Q, and the second defining line at X", () => {
    for (const [id, pointIds] of [["AB", ["A", "B", "P"]], ["AC", ["A", "C", "Q"]], ["BC", ["B", "C"]], ["A_perp_BC", ["A", "X"]]] as const) {
      const segment = constructionLineDisplaySegment(solved.lines[id], solved.scene.points!)!;
      for (const point of pointIds) expect(contains(segment, solved.points[point]), `${id} must reach ${point}`).toBe(true);
    }
  });

  it("does not extend toward points off the line and supports non-unit 3D directions", () => {
    const segment = constructionLineDisplaySegment({ origin: { x: 0, y: 0, z: 0 }, direction: { x: 2, y: 0, z: 2 }, length: 2 },
      [{ x: 10, y: 0, z: 10 }, { x: 10000, y: 10000, z: -10000 }])!;
    expect(contains(segment, { x: 10, y: 0, z: 10 })).toBe(true);
    expect(segment.b.x).toBeLessThan(12);
    expect(constructionLineDisplaySegment({ origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 0 } }, [])).toBeNull();
  });

  it("exports the same bisector through X in the SVG diagram", () => {
    const svg = constructionDiagramSvg(constructionDiagramScene(solved.scene), "Arc");
    const line = svg.match(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" stroke="#0891b2"/)!;
    const xGroup = svg.match(/<g><circle[^>]*\/><text[^>]*>X<\/text><\/g>/)!;
    expect(line).not.toBeNull(); expect(xGroup).not.toBeNull();
    const xy = xGroup[0].match(/cx="([^"]+)" cy="([^"]+)"/)!;
    const segment = { a: { x: Number(line[1]), y: Number(line[2]), z: 0 }, b: { x: Number(line[3]), y: Number(line[4]), z: 0 } };
    expect(contains(segment, { x: Number(xy[1]), y: Number(xy[2]), z: 0 }, 0.01)).toBe(true);
  });
});
