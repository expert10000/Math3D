import { describe, expect, it } from "vitest";
import { adaptSurfaceDefinition } from "./infrastructure";
import { computeSurfaceConvergence, surfaceConvergenceAvailability } from "./surfaceConvergence";

const preset = (familyId: string, domain: { u: { min: number; max: number }; v: { min: number; max: number } }) =>
  adaptSurfaceDefinition({ id: familyId, revision: 1, label: familyId, representation: "parametric", familyId,
    expressions: { x: `preset:${familyId}:x`, y: `preset:${familyId}:y`, z: `preset:${familyId}:z` },
    domain: { kind: "parameter", ...domain } });

describe("Surface convergence", () => {
  it("reduces chart and Mesh area errors for the full unit sphere", () => {
    const definition = preset("sphere", { u: { min: -Math.PI, max: Math.PI }, v: { min: 0, max: Math.PI } });
    const updates: number[] = [];
    const result = computeSurfaceConvergence({ definition, footprint: null }, value => updates.push(value));
    expect(updates).toEqual([1, 2, 3]);
    expect(result.reference?.area).toBe(4 * Math.PI);
    expect(result.rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    for (const quantity of ["area", "gaussian", "meshArea"] as const) {
      const errors = result.rows.map(row => Math.abs(row.measured[quantity]! - 4 * Math.PI));
      expect(errors[2]).toBeLessThan(errors[1]);
      expect(errors[1]).toBeLessThan(errors[0]);
    }
    expect(result.rows[2].coverage.curvature).toBe(4096);
  });

  it("uses the same frozen half-plane footprint for chart and Mesh at every resolution", () => {
    const definition = preset("plane", { u: { min: 0, max: 2 }, v: { min: 0, max: 2 } });
    const footprint = { parameterCoordinates: Float64Array.of(0, 0, 2, 0, 0, 2, 2, 2), selected: Uint8Array.of(1, 0, 1, 0) };
    const result = computeSurfaceConvergence({ definition, footprint });
    expect(result.scope).toBe("selection");
    for (const row of result.rows) {
      expect(row.coverage.requested).toBe(row.resolution ** 2 / 2);
      expect(row.measured.area).toBeCloseTo(2);
      expect(row.measured.meshArea).toBeCloseTo(2);
      expect(row.chartMeshDifference).toBeCloseTo(0);
    }
  });

  it("compares the trimmed Torus without applying a closed-surface reference", () => {
    const definition = preset("torus", { u: { min: -Math.PI, max: Math.PI }, v: { min: -1, max: 1 } });
    const result = computeSurfaceConvergence({ definition, footprint: null });
    expect(result.reference).toBeNull();
    expect(result.rows[2].measured.area).toBeCloseTo(2 * Math.PI * (1.4 + .5 * Math.sin(1)), 2);
    expect(result.rows[2].measured.gaussian).toBeCloseTo(4 * Math.PI * Math.sin(1), 2);
    expect(result.rows[2].meshTriangles).toBe(8192);
  });

  it("derives Mesh area at three fixed grids for the implicit Hyperboloid", () => {
    const definition = adaptSurfaceDefinition({ id: "implicit:hyperboloid", revision: 1, label: "Hyperboloid",
      representation: "implicit", domain: { kind: "spatial-bounds", min: [-1.1, -1.1, -1.1], max: [1.1, 1.1, 1.1] },
      formula: "x*x/(0.8^2) + z*z/(0.8^2) - y*y/(0.6^2) - 1" });
    expect(surfaceConvergenceAvailability(definition).selection).toBe(false);
    const { rows, method } = computeSurfaceConvergence({ definition, footprint: null });
    expect(method).toBe("implicit-isosurface");
    for (const row of rows) {
      expect(row.measured.meshArea).toBeGreaterThan(0);
      expect(row.measured.gaussian).toBeNull();
      expect(row.chartMeshDifference).toBeNull();
      expect(row.coverage.mesh).toBe((row.resolution + 1) ** 3);
    }
  });

  it("withholds values on a rank-deficient source", () => {
    const definition = adaptSurfaceDefinition({ id: "collapsed", revision: 1, label: "Collapsed surface", representation: "parametric",
      domain: { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } }, expressions: { x: "u", y: "0", z: "0" } });
    const { rows } = computeSurfaceConvergence({ definition, footprint: null });
    expect(rows[2].measured).toEqual({ area: null, gaussian: null, mean: null, meshArea: null });
    expect(rows[2].coverage.chart).toBe(0);
  });
});
