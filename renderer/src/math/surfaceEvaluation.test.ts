import { describe, expect, it } from "vitest";
import { Matrix4, Vector3 } from "three";
import { ParametricGeometry } from "three/examples/jsm/geometries/ParametricGeometry.js";
import { compileSurfaceCoordinate } from "./surfaceExpressions";
import { maskInvalidSurfaceGeometry } from "./surfaceGeometryValidity";
import { buildSurfaceSampleSetFromViewer } from "./sampling/surfaceSampling";
import { bakeGraphSurface, bakeParamSurface } from "./bakeSurface";
import { computePrincipalCurvatureAtUV } from "./principalCurvature";
import { computeGraphInvariantsFromProbe } from "./surfaceInvariants";

describe("Surface evaluator and tessellation consistency", () => {
  it("uses powers and implicit multiplication in preview and baked coordinates", () => {
    const expression = "u^2 + 2v";
    const preview = compileSurfaceCoordinate(expression, () => 0);
    expect(preview(3, 2)).toBe(13);
    const result = bakeParamSurface({ surfaceId: "custom", domain: { uMin: 0, uMax: 3, vMin: 0, vMax: 2 },
      resolution: 16, label: "Power", customX: "u", customY: "v", customZ: expression });
    expect("error" in result).toBe(false);
    if ("mesh" in result) expect(Array.from(result.mesh.positions).slice(-3)).toEqual([3, 2, 13]);
  });

  it("refuses wholly undefined graph and parametric surfaces", () => {
    expect(bakeGraphSurface({ surfaceId: "graph_custom", graphExpr: "sqrt(-1)", domain: { xSpan: 2, ySpan: 3 }, resolution: 20, label: "Undefined" })).toHaveProperty("error");
    expect(bakeParamSurface({ surfaceId: "custom", customZ: "sqrt(-1)", domain: { uMin: 0, uMax: 1, vMin: 0, vMax: 1 }, resolution: 16, label: "Undefined" })).toHaveProperty("error");
    expect(Number.isNaN(compileSurfaceCoordinate("bad(", () => 0)(0, 0))).toBe(true);
    expect(computeGraphInvariantsFromProbe("graph_custom", "sqrt(-1)", { x: 0, y: 0, z: 0 })).toBeNull();
    expect(bakeGraphSurface({ surfaceId: "graph_custom", graphExpr: "1e40", domain: { xSpan: 1, ySpan: 1 }, resolution: 20, label: "Float32 overflow" })).toHaveProperty("error");
  });

  it("never renders or samples undefined portions of a surface", () => {
    const geometry = new ParametricGeometry((u, v, target) => target.set(u, v, u < .5 ? NaN : u * v), 4, 4);
    maskInvalidSurfaceGeometry(geometry);
    const validity = geometry.getAttribute("surfaceValidity");
    const indices = geometry.getIndex()!;
    expect(indices.count).toBeGreaterThan(0);
    for (let i = 0; i < indices.count; i++) expect(validity.getX(indices.getX(i))).toBe(1);
    const samples = buildSurfaceSampleSetFromViewer({ geometry, worldMatrix: new Matrix4(), maxSamples: 100, includeUV: true });
    expect(samples.samples.length).toBe(15);
    expect(samples.samples.every(sample => sample.position.x >= .5 && sample.position.toArray().every(Number.isFinite))).toBe(true);
    geometry.dispose();
    const baked = bakeGraphSurface({ surfaceId: "graph_custom", graphExpr: "sqrt(x)", domain: { xSpan: 2, ySpan: 3 }, resolution: 20, label: "Partial domain" });
    expect("mesh" in baked).toBe(true);
    if ("mesh" in baked) {
      for (let i = 0; i < baked.mesh.positions.length; i += 3) expect(baked.mesh.positions[i]).toBeGreaterThan(0);
      expect(baked.mesh.positions.every(Number.isFinite)).toBe(true);
    }
  });

  it("uses one-sided differential stencils at both cylinder seams and open boundaries", () => {
    const paramFunc = (u: number, v: number, target: Vector3) => target.set(Math.cos(u), Math.sin(u), v);
    for (const u of [0, .5, 2 * Math.PI]) for (const v of [-1, 0, 1]) {
      const point = computePrincipalCurvatureAtUV({ paramFunc, u, v, uMin: 0, uMax: 2 * Math.PI, vMin: -1, vMax: 1 });
      expect(point).not.toBeNull();
      expect(point!.H).toBeCloseTo(.5, 4);
      expect(point!.k1).toBeCloseTo(1, 4);
      expect(point!.K).toBeCloseTo(0, 6);
      expect(Math.abs(point!.dir1.dot(new Vector3(0, 0, 1)))).toBeLessThan(1e-5);
      expect(Math.abs(point!.dir2.dot(new Vector3(0, 0, 1)))).toBeCloseTo(1, 5);
    }
    expect(computePrincipalCurvatureAtUV({ paramFunc, u: NaN, v: 0, uMin: 0, uMax: 1, vMin: 0, vMax: 1 })).toBeNull();
    expect(computePrincipalCurvatureAtUV({ paramFunc, u: 0, v: 0, uMin: 0, uMax: 1, vMin: 0, vMax: 1, du: 0 })).toBeNull();
  });
});
