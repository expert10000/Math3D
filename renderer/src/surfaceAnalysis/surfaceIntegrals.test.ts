import { describe, expect, it } from "vitest";
import { adaptSurfaceDefinition, createSurfaceAnalysisRegistry, createSurfaceAnalysisRequest, createSurfaceAnalysisResultStore,
  getSurfaceAnalysisResult, publishSurfaceAnalysisResult, upsertSurfaceAnalysisResult } from "./infrastructure";
import { createSurfaceChartDiagnostics, createSurfaceChartPayload } from "./surfaceChartDiagnostics";
import { createSurfaceCurvatureField, createSurfaceCurvaturePayload } from "./surfaceCurvature";
import { computeSurfaceIntegrals } from "./surfaceIntegrals";
import { buildSurfaceReport, createSurfaceReportEvidence } from "./surfaceReport";

const fixture = (familyId: string, nu: number, nv: number, uMax: number, vMax: number,
  position: (u: number, v: number) => readonly [number, number, number],
  K: (u: number, v: number) => number, H: (u: number, v: number) => number) => {
  const definition = adaptSurfaceDefinition({ id: familyId, revision: 1, label: familyId, representation: "parametric",
    familyId, expressions: { x: `preset:${familyId}:x`, y: `preset:${familyId}:y`, z: `preset:${familyId}:z` },
    domain: { kind: "parameter", u: { min: 0, max: uMax }, v: { min: 0, max: vMax } } });
  const samples = Array.from({ length: nu * nv }, (_, i) => {
    const u = (i % nu) * uMax / (nu - 1); const v = Math.floor(i / nu) * vMax / (nv - 1);
    return { parameter: [u, v] as const, position: position(u, v) };
  });
  const chart = createSurfaceChartDiagnostics({ definition, samples });
  const curvature = createSurfaceCurvatureField({ sampleCount: samples.length,
    positions: samples.flatMap((sample) => sample.position),
    K: samples.map((sample) => K(...sample.parameter)), H: samples.map((sample) => H(...sample.parameter)),
    k1: samples.map((sample) => H(...sample.parameter)), k2: samples.map((sample) => H(...sample.parameter)) });
  return { definition, chart, curvature };
};

describe("Surface integral evidence", () => {
  it("integrates a regular plane and a selected vertex-weighted region", () => {
    const input = fixture("plane", 21, 11, 2, 3, (u, v) => [u, v, 0], () => 0, () => 0);
    const selection = Uint8Array.from({ length: input.chart.sampleCount }, (_, i) => Number(i % 21 < 11));
    const result = computeSurfaceIntegrals({ ...input, selection });
    expect(result.area.value).toBeCloseTo(6, 8);
    expect(result.gaussian.value).toBe(0);
    expect(result.selected?.area.value).toBeCloseTo(3.15, 8);
    expect(result.gaussBonnet.status).toBe("unavailable");
  });

  it("integrates staggered chart rows with qualified edge extension", () => {
    const definition = adaptSurfaceDefinition({ id: "staggered", revision: 1, label: "Staggered plane", representation: "parametric",
      familyId: "plane", expressions: { x: "u", y: "v", z: "0" },
      domain: { kind: "parameter", u: { min: 0, max: 2 }, v: { min: 0, max: 2 } } });
    const samples = Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 ? 10 : 11 }, (_, column) => {
      const u = column * 0.2 + (row % 2 ? 0.1 : 0); const v = row * 0.25;
      return { parameter: [u, v] as const, position: [u, v, 0] as const };
    })).flat();
    const chart = createSurfaceChartDiagnostics({ definition, samples });
    const curvature = createSurfaceCurvatureField({ sampleCount: samples.length,
      positions: samples.flatMap((sample) => sample.position), K: samples.map(() => 0), H: samples.map(() => 0),
      k1: samples.map(() => 0), k2: samples.map(() => 0) });
    const result = computeSurfaceIntegrals({ definition, chart, curvature });
    expect(result.area.status).toBe("sampled");
    expect(result.area.value).toBeCloseTo(4, 8);
    expect(result.area.reason).toContain("extended");
  });

  it("checks full built-in sphere and torus against their Euler characteristic", () => {
    const sphere = fixture("sphere", 61, 31, 2 * Math.PI, Math.PI,
      (u, v) => [Math.sin(v) * Math.cos(u), Math.sin(v) * Math.sin(u), Math.cos(v)], () => 1, () => -1);
    const sphereResult = computeSurfaceIntegrals(sphere);
    expect(sphereResult.area.status).toBe("sampled");
    expect(sphereResult.area.value).toBeCloseTo(4 * Math.PI, 0);
    expect(sphereResult.gaussBonnet.status).toBe("sampled");
    expect(sphereResult.gaussBonnet.residual).toBeCloseTo(0, 0);
    const torus = fixture("torus", 61, 61, 2 * Math.PI, 2 * Math.PI,
      (u, v) => [(2 + Math.cos(v)) * Math.cos(u), (2 + Math.cos(v)) * Math.sin(u), Math.sin(v)],
      (_u, v) => Math.cos(v) / (2 + Math.cos(v)), () => 0);
    const torusResult = computeSurfaceIntegrals(torus);
    expect(torusResult.area.value).toBeCloseTo(8 * Math.PI * Math.PI, 0);
    expect(torusResult.gaussBonnet.status).toBe("sampled");
    expect(torusResult.gaussian.value).toBeCloseTo(0, 1);
  });

  it("withholds totals for a degenerate grid and misaligned curvature", () => {
    const input = fixture("catenoid", 4, 4, 2, 2, (u) => [u, 0, 0], () => -1, () => 0);
    const invalid = computeSurfaceIntegrals(input);
    expect(invalid.area.status).toBe("unavailable");
    const plane = fixture("plane", 4, 4, 2, 2, (u, v) => [u, v, 0], () => 0, () => 0);
    plane.curvature.positions[0] = 999;
    const misaligned = computeSurfaceIntegrals(plane);
    expect(misaligned.area.status).toBe("sampled");
    expect(misaligned.gaussian.status).toBe("unavailable");
  });

  it("withholds a published integral when an input chart is recomputed", () => {
    const input = fixture("plane", 4, 4, 2, 2, (u, v) => [u, v, 0], () => 0, () => 0);
    const { definition, chart, curvature } = input;
    const registry = createSurfaceAnalysisRegistry();
    const request = (kind: "surface-definition" | "chart-diagnostics" | "curvature-field") =>
      createSurfaceAnalysisRequest({ requestId: kind, kind, definition, domain: "surface", method: "surface-sampling" });
    let store = createSurfaceAnalysisResultStore();
    store = publishSurfaceAnalysisResult({ store, registry, request: request("surface-definition"), payload: {
      version: 1, surfaceId: definition.identity.surfaceId, surfaceRevision: definition.identity.surfaceRevision,
      representation: definition.representation, method: "surface-sampling", units: definition.units,
      orientation: definition.orientation, warnings: [], data: { kind: "summary", values: { available: true } },
    } });
    const chartPayload = createSurfaceChartPayload({ definition, method: "numerical-derivatives", chart });
    store = publishSurfaceAnalysisResult({ store, registry, request: request("chart-diagnostics"), payload: chartPayload });
    store = publishSurfaceAnalysisResult({ store, registry, request: request("curvature-field"),
      payload: createSurfaceCurvaturePayload({ definition, method: "surface-sampling", field: curvature }) });
    const integrals = computeSurfaceIntegrals(input);
    const dependencies = (["surface-definition", "chart-diagnostics", "curvature-field"] as const).map((kind) => {
      const result = getSurfaceAnalysisResult(store, definition.identity, kind)!;
      return { kind, state: result.state, resultVersion: result.resultVersion };
    });
    store = upsertSurfaceAnalysisResult(store, { identity: definition.identity, kind: "surface-integrals", state: "ready",
      payload: { ...chartPayload, method: "surface-sampling", data: integrals }, dependencies });
    expect(buildSurfaceReport(definition, store).integrals?.area.value).toBeCloseTo(4, 8);
    store = publishSurfaceAnalysisResult({ store, registry, request: request("chart-diagnostics"), payload: chartPayload });
    const stale = buildSurfaceReport(definition, store);
    expect(stale.integrals).toBeNull();
    expect(stale.sections.find((section) => section.kind === "surface-integrals")?.status).toBe("historical");
    expect(createSurfaceReportEvidence(stale).data?.integrals).toBeNull();
  });
});
