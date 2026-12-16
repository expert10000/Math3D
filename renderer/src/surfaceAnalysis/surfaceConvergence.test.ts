import { describe, expect, it, vi } from "vitest";
import { computeMeshFaceComponents } from "../mesh/meshFaceComponents";
import { computeMeshQualityReport } from "../mesh/meshQualityReport";
import { measureMeshShellVolumes } from "../mesh/meshShellVolumes";
import { computeMeshTopologyInspector } from "../mesh/topologyInspector";
import type { CanonicalSurfaceDefinition, SurfaceAxisDomain } from "./contracts";
import { adaptSurfaceDefinition } from "./infrastructure";
import { computeSurfaceConvergence, surfaceConvergenceAvailability, type SurfaceChartPatchMesh } from "./surfaceConvergence";
import { torusPatchGaussBonnet } from "./torusPatchGaussBonnet";

const preset = (familyId: string, domain: { u: SurfaceAxisDomain; v: SurfaceAxisDomain }) =>
  adaptSurfaceDefinition({ id: familyId, revision: 1, label: familyId, representation: "parametric", familyId,
    expressions: { x: `preset:${familyId}:x`, y: `preset:${familyId}:y`, z: `preset:${familyId}:z` },
    domain: { kind: "parameter", ...domain } });

const implicitStudy = (formula: string) => computeSurfaceConvergence({
  definition: adaptSurfaceDefinition({ id: "implicit:custom", revision: 1, label: "Custom implicit surface", representation: "implicit",
    domain: { kind: "spatial-bounds", min: [-1, -1, -1], max: [1, 1, 1] }, formula }),
  footprint: null,
});

const formulaDefinition = (z: string, min = 0, max = 1) => adaptSurfaceDefinition({
  id: "expression-chart", revision: 1, label: "Expression chart", representation: "parametric",
  expressions: { x: "u", y: "v", z }, units: { length: "m" },
  domain: { kind: "parameter", u: { min, max }, v: { min, max } },
});

describe("Surface convergence", () => {
  it("withholds flux aliased on a fully covered flat chart, while preserving smooth and cancelling flux", () => {
    const definition = formulaDefinition("0");
    const chartBounds = { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 };
    const measure = (z: string) => computeSurfaceConvergence({ definition, footprint: null, chartBounds, fluxField: { x: "0", y: "0", z } });
    const aliased = measure("1-cos(256*pi*x)");
    expect(aliased.areaQualification).toBe("offset-checked");
    expect(aliased.fluxQualification).toBe("offset-disagreement");
    for (const row of aliased.rows) {
      expect(row.measured.area).toBeCloseTo(1, 10);
      expect(row.chartMeshDifference).toBeCloseTo(0, 10);
      expect(row.flux).toEqual({ value: null, covered: row.coverage.requested });
    }
    for (const [field, expected] of [["x-0.5", 0], ["x+y", 1]] as const) {
      const result = measure(field);
      expect(result.fluxQualification).toBe("offset-checked");
      for (const row of result.rows) expect(row.flux?.value).toBeCloseTo(expected, 10);
    }
    // The thin invalid interval falls between midpoints but contains a shifted sample.
    const incomplete = measure("sqrt((y-0.033203125)^2-0.00000001)");
    expect(incomplete.areaQualification).toBe("offset-checked");
    expect(incomplete.fluxQualification).toBe("offset-incomplete");
    for (const row of incomplete.rows) expect(row.flux).toEqual({ value: null, covered: row.coverage.requested });
  });

  it("integrates the signed world-coordinate flux and reverses it with the chart orientation", () => {
    const definition = formulaDefinition("u+2*v");
    const reversed = { ...definition, source: { ...definition.source, expressions: { x: "v", y: "u", z: "v+2*u" } } };
    const fluxField = { x: "0", y: "0", z: "x+y" };
    const chartBounds = { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 };
    const input = { footprint: null, chartBounds, fluxField };
    for (const [source, expected] of [[definition, 1], [reversed, -1]] as const) {
      const study = computeSurfaceConvergence({ ...input, definition: source });
      expect(study.fluxField).toEqual(fluxField);
      for (const row of study.rows) {
        expect(row.measured.area).toBeCloseTo(Math.sqrt(6), 8);
        expect(row.flux?.value).toBeCloseTo(expected, 8);
        expect(row.flux?.covered).toBe(row.coverage.requested);
      }
    }
    expect(() => computeSurfaceConvergence({ definition, footprint: null, fluxField })).toThrow(/requires chart bounds/);
    expect(() => computeSurfaceConvergence({ ...input, definition, fluxField: { ...fluxField, x: "u" } })).toThrow(/valid Fx expression/);
  });

  it("withholds the whole-patch flux when the field is undefined in half the cells", () => {
    const result = computeSurfaceConvergence({ definition: formulaDefinition("u+2*v"), footprint: null,
      chartBounds: { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 },
      fluxField: { x: "0", y: "0", z: "sqrt(x-0.5)" },
    });
    for (const row of result.rows) {
      expect(row.coverage.chart).toBe(row.coverage.requested);
      expect(row.flux).toEqual({ value: null, covered: row.coverage.requested / 2 });
    }
  });

  it("withholds flux totals when the chart area is unresolved", () => {
    const result = computeSurfaceConvergence({ definition: formulaDefinition("1-cos(256*pi*u)"), footprint: null,
      chartBounds: { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 },
      fluxField: { x: "0", y: "0", z: "1" },
    });
    expect(result.areaQualification).toBe("offset-disagreement");
    for (const row of result.rows) expect(row.flux).toEqual({ value: null, covered: row.coverage.requested });
  });

  it("captures the finest indexed disk for a measured custom tilted-plane rectangle", () => {
    const definition = formulaDefinition("u+2*v");
    const chartBounds = { horizontalMin: 0.25, horizontalMax: 0.75, verticalMin: 0.2, verticalMax: 0.6 };
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const study = computeSurfaceConvergence({ definition, footprint: null, chartBounds }, undefined, capture);
    expect(study.areaQualification).toBe("offset-checked");
    expect(capture).toHaveBeenCalledTimes(1);
    const [[mesh]] = capture.mock.calls;
    expect(mesh.bounds).toEqual(chartBounds);
    expect(mesh.resolution).toBe(64);
    expect(mesh.stitchedU).toBeUndefined();
    expect(mesh.stitchedV).toBeUndefined();
    expect(mesh.parameterCoordinates).toBeInstanceOf(Float64Array);
    expect(mesh.parameterCoordinates.slice(0, 2)).toEqual(Float64Array.of(0.25, 0.2));
    expect(mesh.parameterCoordinates.slice(-2)).toEqual(Float64Array.of(0.75, 0.6));
    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({ vertexCount: 4225, faceCount: 8192, boundaryEdgeCount: 256,
      connectedComponentCount: 1, nonManifoldEdgeCount: 0, closed: false });
    expect(topology.boundaryLoops).toHaveLength(1);
    const quality = computeMeshQualityReport(mesh);
    expect(quality.topology.degenerateFaceCount).toBe(0);
    const area = quality.fields.face.triangleArea.reduce((sum, value) => sum + value, 0);
    expect(Math.abs(area - 0.2 * Math.sqrt(6))).toBeLessThan(1e-6);
    expect(Math.abs(area - study.rows.at(-1)!.measured.meshArea!)).toBeLessThan(1e-6);
  });

  it("withholds a custom bake when the fine mesh collapses in Float32 despite full coverage and a passing area check", () => {
    const plane = formulaDefinition("0");
    const definition: CanonicalSurfaceDefinition = { ...plane, source: { ...plane.source, expressions: { x: "16777216+u", y: "v", z: "0" } } };
    const chartBounds = { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 };
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const study = computeSurfaceConvergence({ definition, footprint: null, chartBounds }, undefined, capture);
    expect(study.areaQualification).toBe("offset-checked");
    expect(study.rows.at(-1)?.coverage).toMatchObject({ chart: 4096, mesh: 4096 });
    expect(capture).not.toHaveBeenCalled();
  });

  it("keeps periodic and reversed custom charts outside the measured disk handoff", () => {
    const plane = formulaDefinition("0");
    if (plane.domain.kind !== "parameter") throw new Error("Missing parameter domain");
    const periodic = { ...plane, domain: { ...plane.domain, u: { ...plane.domain.u, periodic: true } } };
    const reversed = { ...plane, orientation: { ...plane.orientation, sign: -1 as const } };
    const chartBounds = { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 };
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    for (const definition of [periodic, reversed]) {
      const study = computeSurfaceConvergence({ definition, footprint: null, chartBounds }, undefined, capture);
      expect(study.areaQualification).toBe("offset-checked");
    }
    expect(capture).not.toHaveBeenCalled();
  });

  it.each(["u", "v"])("flags 128 corrugations aliased along %s in whole and bounded charts", (axis) => {
    const z = "1-cos(256*pi*" + axis + ")";
    const chartBounds = { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 };
    const whole = computeSurfaceConvergence({ definition: formulaDefinition(z), footprint: null });
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const rectangle = computeSurfaceConvergence({ definition: formulaDefinition(z, -0.25, 1.25), footprint: null, chartBounds }, undefined, capture);
    expect(capture).not.toHaveBeenCalled();
    expect(rectangle.scope).toBe("chart-bounds");
    for (const study of [whole, rectangle]) {
      expect(study.areaQualification).toBe("offset-disagreement");
      for (const row of study.rows) {
        expect(row.measured.area).toBeCloseTo(1, 10);
        expect(row.measured.meshArea).toBeCloseTo(1, 10);
        expect(row.coverage).toMatchObject({ chart: row.resolution ** 2, mesh: row.resolution ** 2 });
        expect(row.change).toMatchObject({ area: null, meshArea: null });
        expect(row.chartMeshDifference).toBeNull();
      }
    }
  });

  it("uses offset phases that catch corrugation aliased at eighth-cell offsets too", () => {
    const study = computeSurfaceConvergence({ definition: formulaDefinition("1-cos(1024*pi*v)"), footprint: null });
    expect(study.areaQualification).toBe("offset-disagreement");
    expect(study.rows.at(-1)?.measured.area).toBeCloseTo(1, 10);
  });

  it.each([["0", 1], ["u+2*v", Math.sqrt(6)]] as const)("keeps area comparisons for the plane z=%s", (z, expected) => {
    const study = computeSurfaceConvergence({ definition: formulaDefinition(z), footprint: null });
    expect(study.areaQualification).toBe("offset-checked");
    const finest = study.rows.at(-1)!;
    expect(finest.measured.area).toBeCloseTo(expected, 10);
    expect(finest.measured.meshArea).toBeCloseTo(expected, 10);
    expect(finest.change.area).toBeCloseTo(0, 10);
    expect(finest.change.meshArea).toBeCloseTo(0, 10);
    expect(finest.chartMeshDifference).toBeCloseTo(0, 10);
  });

  it("withholds area comparisons if offset samples hit an invalid strip", () => {
    const z = "sqrt((v-0.033203125)^2-0.00000001)";
    const study = computeSurfaceConvergence({ definition: formulaDefinition(z), footprint: null });
    const finest = study.rows.at(-1)!;
    expect(finest.coverage.chart).toBe(4096);
    expect(study.areaQualification).toBe("offset-incomplete");
    expect(finest.change.area).toBeNull();
    expect(finest.chartMeshDifference).toBeNull();
  });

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

  it("measures a narrow Plane rectangle independently of the source's display sampling", () => {
    const chartBounds = { horizontalMin: 0.201, horizontalMax: 0.211, verticalMin: 0.4, verticalMax: 0.6 };
    const domain = { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } } as const;
    const study = (resolution: number) => computeSurfaceConvergence({
      definition: adaptSurfaceDefinition({ id: "patch-plane", revision: resolution, representation: "parametric", label: "Plane",
        expressions: { x: "u", y: "v", z: "0" }, domain, sampling: { uSegments: resolution, vSegments: resolution } }),
      footprint: null, chartBounds,
    });
    const coarse = study(20);
    expect(study(64)).toEqual(coarse);
    expect(coarse).toMatchObject({
      scope: "chart-bounds", footprint: null, domain: { kind: "parameter", u: { min: 0.201, max: 0.211 }, v: { min: 0.4, max: 0.6 } },
    });
    expect(coarse.patchGaussBonnet).toBeUndefined();
    expect(coarse.rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    for (const row of coarse.rows) {
      expect(row.coverage.chart).toBe(row.resolution ** 2);
      expect(row.measured.area).toBeCloseTo(0.002, 8);
      expect(row.measured.meshArea).toBeCloseTo(0.002, 8);
      expect(row.measured.gaussian).toBeCloseTo(0, 8);
    }
  });

  it("resamples a curved Torus rectangle with the expected area and curvature integral", () => {
    const definition = preset("torus", { u: { min: -Math.PI, max: Math.PI }, v: { min: -1, max: 1 } });
    const result = computeSurfaceConvergence({ definition, footprint: null,
      chartBounds: { horizontalMin: 0, horizontalMax: Math.PI / 2, verticalMin: -Math.PI / 6, verticalMax: Math.PI / 6 } });
    const finest = result.rows[2];
    expect(result.reference).toBeNull();
    expect(finest.coverage.curvature).toBe(4096);
    expect(Math.abs(finest.measured.area! / 1.5441529284924824 - 1)).toBeLessThan(0.001);
    expect(finest.measured.gaussian).toBeCloseTo(Math.PI / 2, 3);
  });

  it("measures a continuous Torus patch across the u seam", () => {
    const definition = preset("torus", { u: { min: -Math.PI, max: Math.PI, periodic: true }, v: { min: -1, max: 1 } });
    const band = { verticalMin: -Math.PI / 6, verticalMax: Math.PI / 6 };
    const start = 5 * Math.PI / 6, end = -5 * Math.PI / 6;
    const chartBounds = { ...band, horizontalMin: start, horizontalMax: end, crossUSeam: true } as const;
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const wrapped = computeSurfaceConvergence({ definition, footprint: null, chartBounds }, undefined, capture);
    const centered = computeSurfaceConvergence({ definition, footprint: null,
      chartBounds: { ...band, horizontalMin: -Math.PI / 6, horizontalMax: Math.PI / 6 } });

    expect(wrapped).toMatchObject({
      scope: "chart-bounds", seam: { axis: "u", start, end, period: 2 * Math.PI },
      domain: { kind: "parameter", u: { min: start, max: end + 2 * Math.PI } },
    });
    expect(centered.seam).toBeUndefined();
    const check = wrapped.patchGaussBonnet;
    const centeredCheck = centered.patchGaussBonnet;
    if (check?.status !== "measured" || centeredCheck?.status !== "measured") throw new Error("Missing disk check");
    expect(check.edgeTerms.vMin).toBeCloseTo(-Math.PI / 6, 12);
    expect(check.edgeTerms.vMax).toBeCloseTo(-Math.PI / 6, 12);
    expect([check.edgeTerms.uEnd, check.edgeTerms.uStart]).toEqual([0, 0]);
    expect(check.cornerTurns).toEqual(Array(4).fill(Math.PI / 2));
    expect(check.eulerCharacteristic).toBe(1);
    expect(check.expected).toBe(2 * Math.PI);
    expect(Math.abs(check.residuals[2]!)).toBeLessThan(5e-5);
    expect(Math.abs(check.residuals[2]! - centeredCheck.residuals[2]!)).toBeLessThan(5e-5);
    for (const [index, row] of wrapped.rows.entries()) {
      const cells = row.resolution ** 2;
      expect(row.coverage).toEqual({ requested: cells, chart: cells, curvature: cells, mesh: cells });
      expect(row.meshTriangles).toBe(2 * cells);
      for (const quantity of ["area", "gaussian", "meshArea"] as const) {
        expect(row.measured[quantity]).toBeCloseTo(centered.rows[index].measured[quantity]!, 6);
      }
    }
    const finest = wrapped.rows[2];
    expect(Math.abs(finest.measured.area! / 1.029435285661655 - 1)).toBeLessThan(0.001);
    expect(Math.abs(finest.measured.gaussian! / (Math.PI / 3) - 1)).toBeLessThan(0.001);
    expect(capture).toHaveBeenCalledTimes(1);
    const mesh = capture.mock.calls[0][0];
    expect(mesh.bounds).toEqual(chartBounds);
    expect(mesh.resolution).toBe(64);
    expect(mesh.stitchedU).toBeUndefined();
    expect(mesh.parameterCoordinates[0]).toBe(start);
    expect(mesh.parameterCoordinates.at(-2)).toBeCloseTo(end, 14);
    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({
      vertexCount: 4225, faceCount: 8192, edgeCount: 12416, boundaryEdgeCount: 256,
      connectedComponentCount: 1, nonManifoldEdgeCount: 0, closed: false,
    });
    expect(topology.boundaryLoops).toHaveLength(1);
    const quality = computeMeshQualityReport(mesh);
    expect(quality.topology.degenerateFaceCount).toBe(0);
    const area = quality.fields.face.triangleArea.reduce((sum, value) => sum + value, 0);
    expect(Math.abs(area - finest.measured.meshArea!)).toBeLessThan(1e-6);
  });

  it("measures and bakes the inner Torus rectangle across the certified v seam", () => {
    const u = { min: -2, max: 2, periodic: false };
    const v = { min: -Math.PI, max: Math.PI, periodic: true };
    const definition = preset("torus", { u, v });
    const start = 5 * Math.PI / 6, end = -5 * Math.PI / 6;
    const chartBounds = { horizontalMin: 0, horizontalMax: Math.PI / 2, verticalMin: start, verticalMax: end, crossVSeam: true } as const;
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const study = computeSurfaceConvergence({ definition, footprint: null, chartBounds }, undefined, capture);
    const finest = study.rows.at(-1)!;
    expect(study).toMatchObject({
      seam: { axis: "v", start, end, period: 2 * Math.PI },
      domain: { kind: "parameter", v: { min: start, max: end + 2 * Math.PI, periodic: false } },
    });
    expect(finest.coverage).toEqual({ requested: 4096, chart: 4096, curvature: 4096, mesh: 4096 });
    expect(Math.abs(finest.measured.area! - 0.7587547650950344)).toBeLessThan(5e-5);
    expect(Math.abs(finest.measured.gaussian! + Math.PI / 2)).toBeLessThan(5e-5);
    if (study.patchGaussBonnet?.status !== "measured") throw new Error("Missing disk check");
    expect(Math.abs(study.patchGaussBonnet.residuals.at(-1)!)).toBeLessThan(5e-5);
    expect(capture).toHaveBeenCalledTimes(1);
    const [[mesh]] = capture.mock.calls;
    expect(mesh.bounds).toEqual(chartBounds);
    expect(mesh.parameterCoordinates[1]).toBe(start);
    expect(mesh.parameterCoordinates.at(-1)).toBeCloseTo(end, 14);
    expect(mesh.parameterCoordinates.at(-2)).toBe(Math.PI / 2);
    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({ vertexCount: 4225, faceCount: 8192, boundaryEdgeCount: 256, nonManifoldEdgeCount: 0 });
    expect(topology.boundaryLoops).toHaveLength(1);

    const trimmed = preset("torus", { u, v: { ...v, min: -3, max: 3 } });
    expect(() => computeSurfaceConvergence({ definition: trimmed, footprint: null, chartBounds })).toThrow(/full-turn Torus v domain/);
    expect(() => computeSurfaceConvergence({ definition, footprint: null, chartBounds: { ...chartBounds, crossUSeam: true } }))
      .toThrow(/Choose one seam/);
  });

  it("stitches a complete Torus u period into one annular mesh and keeps a nearly full turn open", () => {
    const u = { min: -Math.PI, max: Math.PI, periodic: true };
    const definition = preset("torus", { u, v: { min: -1, max: 1 } });
    const chartBounds = { horizontalMin: u.min, horizontalMax: u.max, verticalMin: -Math.PI / 6, verticalMax: Math.PI / 6 };
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const input = { definition, footprint: null, chartBounds };
    const result = computeSurfaceConvergence(input, undefined, capture);
    expect(result).toEqual(computeSurfaceConvergence(input));
    expect(capture).toHaveBeenCalledTimes(1);
    const mesh = capture.mock.calls[0][0];
    expect(mesh).toMatchObject({ bounds: chartBounds, resolution: 64, stitchedU: true });
    expect(mesh.parameterCoordinates).toHaveLength(2 * 4160);
    expect(mesh.parameterCoordinates[0]).toBe(u.min);
    expect(mesh.parameterCoordinates[126]).toBeLessThan(u.max);
    expect(mesh.parameterCoordinates[128]).toBe(u.min);
    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({
      vertexCount: 4160, faceCount: 8192, edgeCount: 12352, boundaryEdgeCount: 128,
      connectedComponentCount: 1, nonManifoldEdgeCount: 0, closed: false,
    });
    expect(topology.boundaryLoops).toHaveLength(2);
    const quality = computeMeshQualityReport(mesh);
    expect(quality.topology.degenerateFaceCount).toBe(0);
    const area = quality.fields.face.triangleArea.reduce((sum, value) => sum + value, 0);
    expect(result.rows[2].measured.meshArea).toBeCloseTo(6.17339074457412, 12);
    expect(Math.abs(area - result.rows[2].measured.meshArea!)).toBeLessThan(1e-6);

    capture.mockClear();
    const nearlyFull = { ...chartBounds, horizontalMax: Math.PI - 0.001 };
    computeSurfaceConvergence({ ...input, chartBounds: nearlyFull }, undefined, capture);
    expect(capture).toHaveBeenCalledTimes(1);
    const openMesh = capture.mock.calls[0][0];
    expect(openMesh.bounds).toEqual(nearlyFull);
    expect(openMesh.stitchedU).toBeUndefined();
    const openTopology = computeMeshTopologyInspector(openMesh)!;
    expect(openTopology).toMatchObject({ vertexCount: 4225, faceCount: 8192, boundaryEdgeCount: 256, nonManifoldEdgeCount: 0 });
    expect(openTopology.boundaryLoops).toHaveLength(1);
  });

  it("stitches both certified Torus periods and measures a positive closed shell", () => {
    const turn = { min: -Math.PI, max: Math.PI, periodic: true };
    const definition = preset("torus", { u: turn, v: turn });
    const chartBounds = { horizontalMin: turn.min, horizontalMax: turn.max, verticalMin: turn.min, verticalMax: turn.max };
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const input = { definition, footprint: null, chartBounds };
    const result = computeSurfaceConvergence(input, undefined, capture);

    expect(result).toEqual(computeSurfaceConvergence(input));
    expect(capture).toHaveBeenCalledTimes(1);
    const [[mesh]] = capture.mock.calls;
    expect(mesh).toMatchObject({ bounds: chartBounds, resolution: 64, stitchedU: true, stitchedV: true });
    expect(mesh.parameterCoordinates).toHaveLength(2 * 4096);
    expect(Array.from(mesh.parameterCoordinates.slice(0, 2))).toEqual([turn.min, turn.min]);
    const lastSample = turn.min + 63 * ((turn.max - turn.min) / 64);
    expect(Array.from(mesh.parameterCoordinates.slice(-2))).toEqual([lastSample, lastSample]);
    expect(Array.from(mesh.indices.slice(-6))).toEqual([4095, 4032, 0, 4095, 0, 63]);

    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({
      vertexCount: 4096, faceCount: 8192, edgeCount: 12288, boundaryEdgeCount: 0,
      connectedComponentCount: 1, nonManifoldEdgeCount: 0, closed: true, watertight: true,
    });
    expect(topology.boundaryLoops).toHaveLength(0);
    const volumes = measureMeshShellVolumes(mesh.positions, mesh.indices, computeMeshFaceComponents(mesh.indices, 4096));
    expect(volumes).toHaveLength(1);
    expect(volumes[0].reason).toBeNull();
    expect(volumes[0].signedVolume).toBeCloseTo(6.886555471264437, 7);
    expect(result.torusVolumeReference).toBeCloseTo(6.908723080762551, 12);
    const signedVolumes = result.rows.map(row => row.signedMeshVolume!);
    expect(signedVolumes[2]).toBe(volumes[0].signedVolume);
    const references = [6.560808001903123, 6.820393917250002, 6.886555471264437];
    signedVolumes.forEach((volume, index) => expect(volume).toBeCloseTo(references[index], 6));
    const errors = signedVolumes.map(volume => Math.abs(volume - result.torusVolumeReference!));
    expect(errors[1]).toBeLessThan(errors[0]);
    expect(errors[2]).toBeLessThan(errors[1]);
    expect(errors[2] / result.torusVolumeReference!).toBeLessThan(0.0033);
    const quality = computeMeshQualityReport(mesh);
    expect(quality.topology.degenerateFaceCount).toBe(0);
    const area = quality.fields.face.triangleArea.reduce((sum, value) => sum + value, 0);
    expect(Math.abs(area - result.rows[2].measured.meshArea!)).toBeLessThan(1e-6);
  });

  it("keeps a nearly full Torus v range open as a two-rim band", () => {
    const turn = { min: -Math.PI, max: Math.PI, periodic: true };
    const definition = preset("torus", { u: turn, v: turn });
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const result = computeSurfaceConvergence({ definition, footprint: null, chartBounds: {
      horizontalMin: turn.min, horizontalMax: turn.max, verticalMin: turn.min, verticalMax: turn.max - 0.001,
    } }, undefined, capture);
    expect(result.torusVolumeReference).toBeUndefined();
    expect(result.rows.every(row => row.signedMeshVolume === undefined)).toBe(true);
    expect(capture).toHaveBeenCalledTimes(1);
    const [[mesh]] = capture.mock.calls;
    expect(mesh.stitchedU).toBe(true);
    expect(mesh.stitchedV).toBeUndefined();
    const topology = computeMeshTopologyInspector(mesh)!;
    expect(topology).toMatchObject({ vertexCount: 4160, boundaryEdgeCount: 128, closed: false });
    expect(topology.boundaryLoops).toHaveLength(2);
  });

  it("skips a bake for uncertified periods, a v-only full turn or triangles that collapse in Mesh precision", () => {
    const turn = { min: -Math.PI, max: Math.PI, periodic: true };
    const definition = preset("torus", { u: turn, v: turn });
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const run = (horizontalMin: number, horizontalMax: number, verticalMin: number, verticalMax: number) =>
      computeSurfaceConvergence({ definition, footprint: null, chartBounds: {
        horizontalMin, horizontalMax, verticalMin, verticalMax,
      } }, undefined, capture);
    const uncertified = preset("torus", { u: { ...turn, periodic: false }, v: turn });
    const chartBounds = { horizontalMin: -Math.PI, horizontalMax: Math.PI, verticalMin: -0.5, verticalMax: 0.5 };
    computeSurfaceConvergence({ definition: uncertified, footprint: null, chartBounds }, undefined, capture);
    expect(run(-0.5, 0.5, -Math.PI, Math.PI).rows[2].meshTriangles).toBe(8192);
    const uncertifiedV = preset("torus", { u: turn, v: { ...turn, periodic: false } });
    computeSurfaceConvergence({ definition: uncertifiedV, footprint: null, chartBounds: {
      ...chartBounds, verticalMin: turn.min, verticalMax: turn.max,
    } }, undefined, capture);
    const narrow = run(0.5, 0.5000000001, 0.5, 0.5000000001);
    expect(narrow.rows[2].measured.meshArea).toBeGreaterThan(0);
    expect(capture).not.toHaveBeenCalled();
  });

  it.each(["u", "v"] as const)("excludes a full-turn %s span from the disk check while measuring the chart", (axis) => {
    const fullTurn = { min: -Math.PI, max: Math.PI, periodic: true };
    const short = { min: -0.5, max: 0.5 };
    const definition = preset("torus", axis === "u" ? { u: fullTurn, v: short } : { u: short, v: fullTurn });
    if (definition.domain.kind !== "parameter") throw new Error("Missing Torus chart");
    const { u, v } = definition.domain;
    const result = computeSurfaceConvergence({ definition, footprint: null, chartBounds: {
      horizontalMin: u.min, horizontalMax: u.max, verticalMin: v.min, verticalMax: v.max,
    } });
    expect(result.patchGaussBonnet).toEqual({ status: "unavailable", reason: "periodic-span" });
    expect(result.rows[2].measured.area).toBeGreaterThan(0);
  });

  it("preserves edge signs for an asymmetric patch and omits the residual for incomplete curvature", () => {
    const domain = { u: { min: 0, max: 1 }, v: { min: 0.2, max: 0.6 } };
    const row = {
      resolution: 1, measured: { area: 1, gaussian: 0.1, mean: null, meshArea: null },
      change: { area: null, gaussian: null, mean: null, meshArea: null },
      coverage: { chart: 1, requested: 2, curvature: 1, mesh: null }, meshTriangles: 0, chartMeshDifference: null,
    };
    expect(torusPatchGaussBonnet(domain, [row])).toMatchObject({
      status: "measured", edgeTerms: { vMin: Math.sin(0.2), uEnd: 0, vMax: -Math.sin(0.6), uStart: 0 }, residuals: [null],
    });
  });

  it("rejects a seam crossing on a trimmed or unsupported chart and rejects a zero arc", () => {
    const request = { footprint: null, chartBounds: {
      horizontalMin: 5 * Math.PI / 6, horizontalMax: -5 * Math.PI / 6, verticalMin: -0.5, verticalMax: 0.5, crossUSeam: true as const,
    } };
    const v = { min: -1, max: 1 };
    const u = { min: -Math.PI, max: Math.PI, periodic: true };
    expect(() => computeSurfaceConvergence({ ...request, definition: preset("torus", { u: { ...u, min: -2.8, max: 2.8 }, v }) }))
      .toThrow("requires a full-turn Torus u domain");
    expect(() => computeSurfaceConvergence({ ...request, definition: preset("catenoid", { u, v }) }))
      .toThrow("requires a full-turn Torus u domain");
    expect(() => computeSurfaceConvergence({ ...request, definition: preset("torus", { u, v }),
      chartBounds: { ...request.chartBounds, horizontalMin: Math.PI, horizontalMax: -Math.PI } }))
      .toThrow("positive interval");
  });

  it("supports graph x/y bounds and rejects bounds that are reversed, outside the chart or nonfinite", () => {
    const definition = adaptSurfaceDefinition({ id: "patch-graph", revision: 1, representation: "explicit", label: "Plane graph",
      formula: "0", domain: { kind: "graph", x: { min: 0, max: 1 }, y: { min: 2, max: 3 } } });
    const chartBounds = { horizontalMin: 0.25, horizontalMax: 0.5, verticalMin: 2.2, verticalMax: 2.4 };
    const input = { definition, footprint: null, chartBounds };
    const result = computeSurfaceConvergence(input);
    expect(result.domain).toMatchObject({ kind: "graph", x: { min: 0.25, max: 0.5 }, y: { min: 2.2, max: 2.4 } });
    expect(result.rows[2].measured.area).toBeCloseTo(0.05, 8);
    expect(() => computeSurfaceConvergence({ ...input, chartBounds: { ...chartBounds, horizontalMax: 0.2 } }))
      .toThrow("Maximum must be greater than minimum.");
    expect(() => computeSurfaceConvergence({ ...input, chartBounds: { ...chartBounds, verticalMin: 1.9 } }))
      .toThrow("Enter a value between 2 and 3.");
    expect(() => computeSurfaceConvergence({ ...input, chartBounds: { ...chartBounds, horizontalMin: NaN } }))
      .toThrow("Enter a finite number.");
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

  it.each(["10^100", "10^(-100)"])("keeps implicit Mesh area stable when the level-set equation is scaled by %s", (scale) => {
    const formula = "x*x + y*y + z*z - 0.64";
    const baseline = implicitStudy(formula);
    const scaled = implicitStudy(`${scale}*(${formula})`);
    expect(scaled.rows.map(row => row.resolution)).toEqual([16, 32, 64]);
    for (const [index, row] of scaled.rows.entries()) {
      const expected = baseline.rows[index];
      expect(row.coverage.mesh).toBe((row.resolution + 1) ** 3);
      expect(row.meshTriangles).toBe(expected.meshTriangles);
      expect(row.meshTriangles).toBeGreaterThan(0);
      expect(row.measured.meshArea).toBeGreaterThan(0);
      const relativeError = Math.abs(row.measured.meshArea! - expected.measured.meshArea!) / expected.measured.meshArea!;
      expect(relativeError).toBeLessThan(1e-6);
      if (index > 0) expect(row.change.meshArea).toBeGreaterThan(0);
    }
  });

  it("reports incomplete coverage and withholds implicit Mesh area for nonfinite samples", () => {
    const { rows } = implicitStudy("sqrt(x) - 0.25");
    for (const row of rows) {
      const size = row.resolution + 1;
      expect(row.coverage).toEqual({ requested: size ** 3, mesh: (row.resolution / 2 + 1) * size ** 2, chart: null, curvature: null });
      expect(row.meshTriangles).toBe(0);
      expect(row.measured.meshArea).toBeNull();
      expect(row.change.meshArea).toBeNull();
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
