import { describe, expect, it } from "vitest";
import { createMeshAnalysisMeshIdentity, createMeshAnalysisResultStore, upsertMeshAnalysisResult,
  meshAnalysisResultKey, type MeshAnalysisMeshIdentity } from "./analysisResultStore";
import { computeMeshQualityReport } from "./meshQualityReport";
import { computeMeshDifferentialGeometry } from "./meshDifferentialGeometry";
import { createMeshScientificReport, meshScientificReportCsv, meshScientificReportHtml } from "./meshScientificReport";
import type { SurfaceMeshData } from "./surfaceMesh";

const mesh: SurfaceMeshData = { label: "Triangle", positions: Float32Array.from([0,0,0,1,0,0,0,1,0]),
  indices: Uint32Array.from([0,1,2]), normals: null, source: { kind: "proceduralObjects" } };
const identity = createMeshAnalysisMeshIdentity(mesh);
function fixture(kind = "quality", payload: unknown = computeMeshQualityReport(mesh)) {
  const store = upsertMeshAnalysisResult(createMeshAnalysisResultStore(), { mesh: identity, kind,
    payload, now: 100, computeTimeMs: 2 });
  const key = meshAnalysisResultKey(identity, kind);
  return { store, key, result: store.entries[key]! };
}
describe("Mesh scientific reports", () => {
  it("reports verified triangle measurements with units and bounded exports", () => {
    const { store, key, result } = fixture();
    const report = createMeshScientificReport(store, identity, result, key);
    expect(report.qualification.status).toBe("current");
    expect(report.distributions.find(row => row.quantity === "Triangle area")).toMatchObject({ min: 0.5,
      mean: 0.5, max: 0.5, count: 1, excluded: 0, unit: "mesh units^2" });
    expect(report.distributions.find(row => row.quantity === "Minimum angle")?.mean).toBeCloseTo(45);
    expect(report.publication.assessment.status).toBe("recorded");
    expect(JSON.stringify(report)).not.toContain('"faceValidMask"');
    expect(meshScientificReportHtml(report)).toContain("Source and reproducibility");
  });
  it.each(["stale", "running", "queued", "error", "cancelled", "deferred"] as const)("withholds %s values in every format", state => {
    const { store, key, result } = fixture();
    const changed = { ...result, state };
    const report = createMeshScientificReport({ ...store, entries: { [key]: changed } }, identity, changed, key);
    expect(report.distributions).toEqual([]); expect(report.measurements).toEqual([]);
    expect(report.publication.summary).toBeNull();
    expect(meshScientificReportHtml(report)).not.toContain("<h2>Field statistics</h2>");
    expect(meshScientificReportCsv(report)).not.toContain("distribution.Triangle area");
  });
  it("withholds old generations, missing artifacts and invalid dependencies", () => {
    const { store, key, result } = fixture();
    const changed: MeshAnalysisMeshIdentity = { ...identity, key: "changed", revision: "changed" };
    expect(createMeshScientificReport(store, changed, result, key).qualification.status).toBe("historical");
    expect(createMeshScientificReport(store, identity, { ...result, payload: null }, key).qualification.status).toBe("unavailable");
    const dependent = { ...result, dependencies: [{ kind: "curvature", state: "ready" as const, key: "missing", resultVersion: 1 }] };
    expect(createMeshScientificReport(store, identity, dependent, key).distributions).toEqual([]);
  });
  it("excludes masked and nonfinite field samples and computes stable population deviation", () => {
    const { store, key, result } = fixture("field-calculus", { operator: "laplacian", source: "x", itemSize: 1,
      values: Float64Array.from([1, 3, 1000, NaN, Infinity]), validMask: Uint8Array.from([1,1,0,1,1]), validCount: 2 });
    expect(createMeshScientificReport(store, identity, result, key).distributions[0]).toMatchObject({
      count: 2, excluded: 3, min: 1, mean: 2, max: 3, std: 1, unit: "source units / mesh units²" });
  });
  it("covers all curvature fields and records numerical limitations", () => {
    const { store, key, result } = fixture("curvature", computeMeshDifferentialGeometry(mesh));
    const report = createMeshScientificReport(store, identity, result, key);
    expect(report.distributions).toHaveLength(6);
    expect(report.conventions.find(row => row.quantity === "gaussian Curvature")?.value).toBe("angle-defect");
    expect(report.independentCheck).toContain("No independent numerical certification");
  });
  it("escapes user and backend text and produces offline, script-free HTML", () => {
    const { store, key, result } = fixture("geodesic", { length: 4, message: '<img src=x onerror="alert(1)">', warnings: ["=IMPORTXML(x)"] });
    const report = createMeshScientificReport(store, identity, { ...result,
      identity: { ...identity, label: "<script>alert(1)</script>" } }, key);
    const html = meshScientificReportHtml(report);
    expect(html).not.toContain("<script>"); expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;"); expect(html).toContain("default-src 'none'");
    expect(html).toContain("@media print");
    expect(meshScientificReportCsv(report)).toContain('"\'=IMPORTXML(x)"');
  });
});
