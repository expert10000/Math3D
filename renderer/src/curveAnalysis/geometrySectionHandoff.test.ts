import { Vector2 } from "three";
import { describe, expect, it } from "vitest";
import type { MeshSectionResult, SectionPlane, SectionPolyline } from "../geometry/meshSection";
import { curveFromSceneDefinition, editSceneCurve, emptyCurveScene } from "./curveScene";
import { appendSectionToCurveScene, geometrySectionCurveSummary } from "./geometrySectionHandoff";

const source = { id: "geometry-square", name: "Square", revision: 1 };
const plane: SectionPlane & { preset: "xy"; offset: number } = {
  origin: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 0, z: 1 }, preset: "xy", offset: 0,
};
const triangle = [[0, 0, 0], [3, 0, 0], [0, 0, 4]];

function transferredBoundary(points: number[][], closed: boolean, length: number) {
  const vertices = points.map(([x, y, z]) => ({ x, y, z }));
  const polyline: SectionPolyline = { points: vertices, closed, length, area: closed ? 1 : null };
  const section: MeshSectionResult = {
    polylines: [polyline], closedPolygons: closed ? [vertices] : [],
    segmentCount: vertices.length - (closed ? 0 : 1), curveLength: length, closed, area: polyline.area,
    areaUnavailableReason: closed ? null : "Open boundary", equivalentRadius: null, faceAligned: false,
    regions: closed ? [{ outer: { points: vertices, projected: vertices.map(({ x, y }) => new Vector2(x, y)), area: 1 }, holes: [] }] : [],
  };
  return appendSectionToCurveScene(emptyCurveScene(), section, source, plane);
}

describe("transferred section curve measurements", () => {
  it("measures edited vertices and reports import measurements separately", () => {
    const scene = transferredBoundary([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], true, 4);
    const { id, definition } = scene.entries[0];
    const original = geometrySectionCurveSummary(definition);
    expect(original).toEqual({
      current: { segmentCount: 4, length: 4, closed: true },
      imported: { segmentCount: 4, length: 4, role: "Outer boundary", geometryRevision: "1" },
    });

    for (const points of [triangle, [...triangle, triangle[0]]]) {
      const edited = editSceneCurve(scene, id, {
        definition: { ...definition, source: { ...definition.source, points, pointCount: points.length } },
      }).entries[0].definition;
      expect(geometrySectionCurveSummary(edited)).toEqual({
        current: { segmentCount: 3, length: 12, closed: true }, imported: original!.imported,
      });
      expect(edited.identity.curveRevision).toBe(2);
      expect(edited.source.settings).toEqual(definition.source.settings);
      expect(edited.dependencies).toEqual(definition.dependencies);
      const curve = curveFromSceneDefinition(edited);
      expect(curve.domain.breakpoints).toHaveLength(4);
      expect(curve.eval(1)).toEqual(curve.eval(0));
    }
  });

  it("counts only recorded segments on an open section curve", () => {
    const { definition } = transferredBoundary(triangle, false, 8).entries[0];
    expect(geometrySectionCurveSummary(definition)).toEqual({
      current: { segmentCount: 2, length: 8, closed: false },
      imported: { segmentCount: 2, length: 8, role: "Open boundary", geometryRevision: "1" },
    });
    expect(curveFromSceneDefinition(definition).eval(1)).toEqual({ x: 0, y: 0, z: 4 });
  });
});
