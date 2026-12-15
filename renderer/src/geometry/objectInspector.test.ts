import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { inspectGeometryDefinition, sphereInspectorSurface, sphereInspectorTangent } from "./objectInspector";
import { createGeometryObject } from "./proceduralObjects";

describe("Geometry Inspector mathematical definitions", () => {
  it("uses the analytic sphere even when display segments change", () => {
    const object = createGeometryObject("sphere", "s1");
    const baseline = inspectGeometryDefinition(object);
    expect(baseline.equation).toBe("x² + y² + z² = 1");
    expect(baseline.invariants.map(row => row.exact)).toEqual(["4π", "4π/3", "1", "1", "2"]);
    expect(baseline.invariants[0].value).toBeCloseTo(12.566370614, 9);
    object.params.widthSegments = 12;
    expect(inspectGeometryDefinition(object).invariants).toEqual(baseline.invariants);
    expect(inspectGeometryDefinition(object).representation[0].value).toBe("12");
  });

  it("computes world equations, curvature and volume after translation and uniform scaling", () => {
    const object = createGeometryObject("sphere", "s1");
    object.params.radius = 2;
    object.transform.position = { x: 2, y: -1, z: 3 };
    object.transform.scale = { x: 2, y: 2, z: 2 };
    const data = inspectGeometryDefinition(object);
    expect(data.equation).toBe("(x − 2)² + (y + 1)² + (z − 3)² = 16");
    expect(data.sphere?.levelSet).toBe("(x - 2)^2 + (y + 1)^2 + (z - 3)^2 - 16");
    expect(data.invariants.find(row => row.label === "Gaussian curvature")?.value).toBe(1 / 16);
    expect(data.invariants.find(row => row.label === "Volume")?.value).toBeCloseTo(256 * Math.PI / 3);
    expect(sphereInspectorSurface(data.sphere!).x).toBe("2 + 4*sin(v)*cos(u)");
  });

  it("reports an ellipsoid after nonuniform scaling and treats point glyphs as points", () => {
    const object = createGeometryObject("sphere", "s1");
    object.transform.scale = { x: 1, y: 2, z: 3 };
    const data = inspectGeometryDefinition(object);
    expect(data.source).toBe("Analytic ellipsoid");
    expect(data.equation).toBe("(q₁/1)² + (q₂/2)² + (q₃/3)² = 1");
    expect(data.sphere).toBeNull();
    expect(data.invariants.map(row => row.label)).toEqual(["Volume", "Euler characteristic of boundary"]);
    expect(data.invariants[0].value).toBeCloseTo(8 * Math.PI);
    object.params.scenePoint = true;
    expect(inspectGeometryDefinition(object)).toMatchObject({ source: "Point", invariants: [], equation: null });
  });

  it("places the tangent at the analytic surface and rotates the plane normal into the radial direction", () => {
    const sphere = { centre: { x: 1, y: 2, z: 3 }, radius: 2, levelSet: "" };
    const tangent = sphereInspectorTangent(sphere, { x: 1.9, y: 2, z: 3 });
    expect(tangent.position).toEqual({ x: 3, y: 2, z: 3 });
    expect(tangent.normal).toEqual({ x: 1, y: 0, z: 0 });
    const { x, y, z } = tangent.rotation;
    const degrees = Math.PI / 180;
    const rotated = new Vector3(0, 0, 1).applyEuler(new Euler(x * degrees, y * degrees, z * degrees));
    expect(rotated.distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-12);
    expect(sphereInspectorTangent(sphere).position).toEqual({ x: 1, y: 2, z: 5 });
  });
});
