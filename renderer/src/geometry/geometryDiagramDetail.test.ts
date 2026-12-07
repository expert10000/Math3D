import { expect, it } from "vitest";
import { geometryDiagramDetail } from "./geometryDiagramDetail";
import type { GeometryScene } from "./types";

const scene: GeometryScene = {
  points: [
    { id: "A", x: -.2, y: 1.35, z: 0 }, { id: "B", x: -1.4, y: -.7, z: 0 }, { id: "C", x: 1.6, y: -.55, z: 0 },
    { id: "O", x: .08, y: -.19, z: 0 }, { id: "M", x: .15, y: -1.75, z: 0 }, { id: "X", x: .01, y: -1.75, z: 0 },
    { id: "P", x: -9, y: -13, z: 0 }, { id: "Q", x: -8, y: 10, z: 0 },
  ], segments: [{ a: { x: -24, y: -14, z: 0 }, b: { x: 1, y: 11, z: 0 } }],
};

it("frames ABC, the local circumcircle, and X without distant auxiliaries", () => {
  const original = JSON.stringify(scene), detail = geometryDiagramDetail(scene)!;
  expect(detail).not.toBeNull();
  expect(detail.pointIds).toEqual(["A", "B", "C", "O", "M", "X"]);
  for (const point of scene.points!.filter(point => detail.pointIds.includes(point.id!))) {
    expect(point.x).toBeGreaterThanOrEqual(detail.bounds.min.x); expect(point.x).toBeLessThanOrEqual(detail.bounds.max.x);
    expect(point.y).toBeGreaterThanOrEqual(detail.bounds.min.y); expect(point.y).toBeLessThanOrEqual(detail.bounds.max.y);
  }
  expect(detail.bounds.max.x - detail.bounds.min.x).toBeLessThan(4);
  expect(detail.bounds.max.y - detail.bounds.min.y).toBeLessThan(4);
  expect(JSON.stringify(scene)).toBe(original);
});

it("follows scene edits and omits an inset when no zoomed detail is needed", () => {
  const edited = { ...scene, points: scene.points!.map(point => point.id === "A" ? { ...point, y: 2 } : point) };
  expect(geometryDiagramDetail(edited)!.bounds).not.toEqual(geometryDiagramDetail(scene)!.bounds);
  expect(geometryDiagramDetail({ points: scene.points!.filter(point => !["P", "Q"].includes(point.id!)) })).toBeNull();
  expect(geometryDiagramDetail({ ...scene, points: scene.points!.filter(point => point.id !== "X") })).toBeNull();
});

it("keeps editable ABC visible when a drag temporarily removes derived points", () => {
  const incomplete = { points: scene.points!.filter(point => ["A", "B", "C"].includes(point.id!)) };
  expect(geometryDiagramDetail(incomplete)).toBeNull();
  const recovery = geometryDiagramDetail(incomplete, true)!;
  expect(recovery.pointIds).toEqual(["A", "B", "C"]);
  expect(recovery.bounds.min).toEqual({ x: -1.4, y: -.7, z: 0 });
  expect(recovery.bounds.max).toEqual({ x: 1.6, y: 1.35, z: 0 });
});
