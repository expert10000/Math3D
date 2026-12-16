import { describe, expect, it, vi } from "vitest";
import { analysisResultKey } from "../analysis/resultStore";
import { adaptSurfaceDefinition, createSurfaceAnalysisRegistry, createSurfaceAnalysisRequest, createSurfaceAnalysisResultStore,
  getSurfaceAnalysisResult, publishSurfaceAnalysisResult } from "./infrastructure";
import type { SurfaceAnalysisPayload, SurfaceResultKind } from "./contracts";
import { createSurfaceLocalProbe } from "./surfaceProbe";
import { createSurfaceCurveLayer, createSurfaceFeatureLayer } from "./surfaceResultLayers";
import { buildSurfaceReport } from "./surfaceReport";
import { createMeasuredChartPatchMesh, createSurfaceMeshForHandoff } from "./surfaceMeshHandoff";
import { computeSurfaceIntegrals } from "./surfaceIntegrals";
import { computeSurfaceConvergence, type SurfaceChartPatchMesh } from "./surfaceConvergence";
import { surfaceSnapshotReportShape } from "./surfaceSnapshotValidation";
import { recordedSurfaceConvergenceCsv } from "./surfaceConvergenceCsv";
import { verifyRecordedSurfacePatchMesh } from "./recordedSurfacePatchMeshVerification";
import { createSurfaceCurvatureField, createSurfaceCurvaturePayload } from "./surfaceCurvature";
import { createSurfaceAnalysisWorkspaceDocument, parseSurfaceAnalysisWorkspace, serializeSurfaceAnalysisWorkspace, type SavedSurfaceResultReference } from "./persistence";
import { captureSavedSurfaceSnapshot, exportPortableSurfaceSnapshot, importPortableSurfaceSnapshot,
  MAX_SURFACE_SNAPSHOT_CHARACTERS, persistSavedSurfaceReference, readSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { MAX_SURFACE_ARTIFACT_BYTES } from "./surfaceSnapshotArtifactTypes";
import { IndexedDBSurfaceSnapshotArtifacts, loadSurfaceSnapshotReference, persistSurfaceSnapshotArtifact,
  planSurfaceSnapshotImport, SurfaceSnapshotCommitQueue, surfaceSnapshotArtifactBytes, verifySurfaceSnapshotArtifact,
  type SurfaceSnapshotArtifactStore } from "./surfaceSnapshotArtifacts";

const definition = adaptSurfaceDefinition({ id: "snapshot-plane", revision: 3, label: "Plane", representation: "parametric",
  expressions: { x: "u", y: "v", z: "0" }, domain: { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } } });
const registry = createSurfaceAnalysisRegistry();
const payload = (data: SurfaceAnalysisPayload["data"], source = definition): SurfaceAnalysisPayload => ({ version: 1, surfaceId: source.identity.surfaceId,
  surfaceRevision: source.identity.surfaceRevision, representation: source.representation, method: "surface-sampling",
  units: source.units, orientation: source.orientation, warnings: [], data });
const probe = createSurfaceLocalProbe({ probeId: "probe-a", domainCoordinate: { kind: "uv", u: 0.125, v: 0.75 },
  position: [0.125, 0.75, -0], normal: [0, 0, 1], principalCurvatures: [2, -1],
  principalDirections: [[1, 0, 0], [0, 1, 0]], firstFundamentalForm: [1, 0, 1], secondFundamentalForm: [2, 0, -1] }, 73);
function fixture(kind: SurfaceResultKind = "surface-probe", data: SurfaceAnalysisPayload["data"] = probe,
  targetId: string | undefined = probe.probeId, source = definition) {
  let store = publishSurfaceAnalysisResult({ store: createSurfaceAnalysisResultStore(), registry,
    request: createSurfaceAnalysisRequest({ requestId: "source", kind: "surface-definition", definition: source, domain: "surface", method: "surface-sampling" }),
    payload: payload({ kind: "summary", values: {} }, source), now: 10 });
  store = publishSurfaceAnalysisResult({ store, registry,
    request: createSurfaceAnalysisRequest({ requestId: "result", kind, definition: source, domain: "surface", method: "surface-sampling" }),
    payload: payload(data, source), now: 20 });
  const result = getSurfaceAnalysisResult(store, source.identity, kind)!;
  const reference: SavedSurfaceResultReference = { id: "saved", resultKey: analysisResultKey(source.identity, kind), kind, variant: "default",
    identity: source.identity, label: "Saved", visible: true, targetId,
    resultReceipt: { resultVersion: result.resultVersion, updatedAt: result.updatedAt, parameterHash: result.parameterHash } };
  return { store, result, reference };
}
const archive = (input = fixture()) => ({ ...input.reference,
  snapshot: captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store) });

describe("Exact saved Surface snapshots", () => {
  it("verifies UTF-8 artifact bytes and rejects missing, truncated or changed content", async () => {
    const text = "Exact Ω snapshot", { bytes, artifact } = await surfaceSnapshotArtifactBytes(text);
    expect(artifact.byteLength).toBe(new TextEncoder().encode(text).length);
    expect(await verifySurfaceSnapshotArtifact(bytes, artifact)).toBe(text);
    expect((await surfaceSnapshotArtifactBytes(text)).artifact).toEqual(artifact);
    await expect(verifySurfaceSnapshotArtifact(undefined, artifact)).rejects.toThrow(/missing or corrupted/i);
    await expect(verifySurfaceSnapshotArtifact(bytes.subarray(1), artifact)).rejects.toThrow(/corrupted/i);
    const changed = bytes.slice(); changed[0] ^= 1;
    await expect(verifySurfaceSnapshotArtifact(changed, artifact)).rejects.toThrow(/corrupted/i);
    await expect(new IndexedDBSurfaceSnapshotArtifacts().put("snapshot")).rejects.toThrow(/unavailable/i);
  });

  it("links references only after artifact durability and preserves the previous save when either stage fails", async () => {
    const reference = archive(), { artifact } = await surfaceSnapshotArtifactBytes(reference.snapshot!);
    const events: string[] = [];
    let finish!: () => void;
    const store: SurfaceSnapshotArtifactStore = { put: async () => { events.push("write"); await new Promise<void>(resolve => { finish = resolve; }); events.push("durable"); return artifact; }, load: async () => reference.snapshot! };
    let saved: SavedSurfaceResultReference | null = null;
    const pending = persistSurfaceSnapshotArtifact(reference, store, stored => { events.push("linked"); saved = stored; });
    expect(events).toEqual(["write"]);
    expect(saved).toBeNull();
    finish();
    const linked = await pending;
    expect(events).toEqual(["write", "durable", "linked"]);
    expect(linked.snapshot).toBeUndefined();
    expect(linked.snapshotArtifact).toEqual(artifact);
    expect((await loadSurfaceSnapshotReference(linked, store)).snapshot).toBe(reference.snapshot);
    const previous = saved;
    await expect(persistSurfaceSnapshotArtifact(reference, { ...store, put: async () => { throw Error("disk quota"); } }, stored => { saved = stored; })).rejects.toThrow(/quota/);
    expect(saved).toBe(previous);
    await expect(persistSurfaceSnapshotArtifact(reference, { ...store, put: async () => artifact }, () => { throw Error("metadata quota"); })).rejects.toThrow(/metadata/);
    expect(saved).toBe(previous);
    await expect(loadSurfaceSnapshotReference(linked, { ...store, load: async () => { throw Error("missing data"); } })).rejects.toThrow(/missing/);
  });

  it("deduplicates imports, migrates matching inline snapshots and keeps unrelated occupied IDs", async () => {
    const inline = archive(), { artifact } = await surfaceSnapshotArtifactBytes(inline.snapshot!);
    const candidate = { ...inline, snapshot: undefined, snapshotArtifact: artifact };
    const plan = planSurfaceSnapshotImport([], candidate, inline.snapshot!);
    expect(plan.alreadyPresent).toBe(false);
    expect(plan.reference.id).toBe(`import:${artifact.id}`);
    expect(planSurfaceSnapshotImport([plan.reference], candidate, inline.snapshot!)).toMatchObject({ alreadyPresent: true, reference: { id: plan.reference.id } });
    const migrated = planSurfaceSnapshotImport([inline], candidate, inline.snapshot!);
    expect(migrated).toMatchObject({ alreadyPresent: true, reference: { id: inline.id, snapshotArtifact: artifact } });
    expect(migrated.reference.snapshot).toBeUndefined();
    const occupied = { ...inline, id: plan.reference.id, snapshot: undefined, targetId: "unrelated" };
    const kept = planSurfaceSnapshotImport([occupied], candidate, inline.snapshot!);
    expect(kept.reference.id).toBe(`${plan.reference.id}:2`);
    expect(occupied.targetId).toBe("unrelated");
  });

  it("serializes concurrent commits and recovers after a failed queued operation", async () => {
    const queue = new SurfaceSnapshotCommitQueue(), events: string[] = [];
    let finish!: () => void;
    const first = queue.run(async () => { events.push("first"); await new Promise<void>(resolve => { finish = resolve; }); throw Error("first failed"); });
    const second = queue.run(() => { events.push("second"); return "saved"; });
    await Promise.resolve();
    expect(events).toEqual(["first"]);
    finish();
    await expect(first).rejects.toThrow(/first failed/);
    await expect(second).resolves.toBe("saved");
    expect(events).toEqual(["first", "second"]);
  });

  it("imports old exact exports and round-trips portable metadata without changing snapshot bytes", () => {
    const reference = archive();
    const legacy = importPortableSurfaceSnapshot(reference.snapshot!);
    expect(legacy.snapshot).toBe(reference.snapshot);
    expect(readSavedSurfaceSnapshot(legacy).snapshot?.result.payload?.data).toEqual(probe);
    const packaged = exportPortableSurfaceSnapshot({ ...reference, label: "Retained label", visible: false });
    const restored = importPortableSurfaceSnapshot(packaged);
    expect(restored).toMatchObject({ label: "Retained label", visible: false, snapshot: reference.snapshot });
    expect(restored.snapshotArtifact).toBeUndefined();
  });

  it("rejects unsupported, corrupted and misbound portable files before importing", () => {
    const reference = archive(), packaged = JSON.parse(exportPortableSurfaceSnapshot(reference));
    for (const data of [{}, { ...packaged, version: 2 }, { ...packaged, snapshot: "broken" },
      { ...packaged, reference: { ...packaged.reference, label: {} } },
      { ...packaged, reference: { ...packaged.reference, targetId: "another-probe" } }]) {
      expect(() => importPortableSurfaceSnapshot(JSON.stringify(data))).toThrow();
    }
  });

  it("accepts larger portable artifacts while preserving the original inline-size guard", () => {
    const input = fixture(), large = { ...input.result, backend: "x".repeat(MAX_SURFACE_SNAPSHOT_CHARACTERS) };
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, large, input.store)).toThrow(/limit/i);
    const snapshot = captureSavedSurfaceSnapshot(input.reference, definition, large, input.store, undefined, undefined, MAX_SURFACE_ARTIFACT_BYTES);
    expect(snapshot.length).toBeGreaterThan(MAX_SURFACE_SNAPSHOT_CHARACTERS);
    expect(importPortableSurfaceSnapshot(snapshot).snapshot).toBe(snapshot);
  });

  it("round-trips an eight-MiB typed array through a portable report without overflowing the decoder stack", () => {
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 1, omittedSections: 8 }, undefined);
    const areaWeights = new Float64Array(1024 * 1024).fill(0.125);
    const report = { ...buildSurfaceReport(definition, input.store), integrals: {
      ...computeSurfaceIntegrals({ definition, chart: null }), sampleCount: areaWeights.length, areaWeights,
    } };
    const snapshot = captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store,
      report, undefined, MAX_SURFACE_ARTIFACT_BYTES);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    const recovered = readSavedSurfaceSnapshot(imported, MAX_SURFACE_ARTIFACT_BYTES).snapshot!.report!.integrals!.areaWeights;
    expect(recovered).toBeInstanceOf(Float64Array);
    expect(recovered.length).toBe(areaWeights.length);
    expect(recovered.every(value => Object.is(value, 0.125))).toBe(true);
    expect(imported.snapshot).toBe(snapshot);
  }, 30_000);

  it("verifies an exact portable custom mesh and keeps report evidence available for altered buffers", () => {
    const source = adaptSurfaceDefinition({ id: "snapshot-tilted-plane", revision: 3, label: "Tilted plane", representation: "parametric",
      expressions: { x: "u", y: "v", z: "u+2*v" }, units: { length: "m" }, domain: definition.domain });
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1",
      sections: [], recordedSections: 1, omittedSections: 8 }, undefined, source);
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const convergence = computeSurfaceConvergence({ definition: source, footprint: null,
      chartBounds: { horizontalMin: 0.25, horizontalMax: 0.75, verticalMin: 0.2, verticalMax: 0.6 } }, undefined, capture);
    const [[mesh]] = capture.mock.calls;
    const model = { ...buildSurfaceReport(source, input.store), convergence };
    const roundTrip = (report: typeof model & { recordedPatchMesh?: SurfaceChartPatchMesh }) => {
      const snapshot = captureSavedSurfaceSnapshot(input.reference, source, input.result, input.store, report);
      const portable = exportPortableSurfaceSnapshot({ ...input.reference, snapshot });
      return readSavedSurfaceSnapshot(importPortableSurfaceSnapshot(portable)).snapshot!;
    };
    const saved = roundTrip({ ...model, recordedPatchMesh: mesh });
    const archived = saved.report!.recordedPatchMesh!;
    for (const key of ["positions", "indices", "parameterCoordinates"] as const) {
      expect(new Uint8Array(archived[key].buffer)).toEqual(new Uint8Array(mesh[key].buffer));
    }
    const verification = verifyRecordedSurfacePatchMesh(saved.report!);
    if (verification?.status !== "verified") throw new Error("Custom patch did not verify");
    expect(Math.abs(verification.meshArea - 0.2 * Math.sqrt(6))).toBeLessThan(1e-6);
    const csv = recordedSurfaceConvergenceCsv(saved);
    expect(csv).toContain("offset-checked");

    const positions = mesh.positions.slice();
    positions[2] += 0.25;
    const recovered = roundTrip({ ...model, recordedPatchMesh: { ...mesh, positions } });
    expect(verifyRecordedSurfacePatchMesh(recovered.report!)).toMatchObject({ status: "inconsistent" });
    expect(recordedSurfaceConvergenceCsv(recovered)).toBe(csv);

    const parameterCoordinates = mesh.parameterCoordinates.slice();
    parameterCoordinates[0] += 0.001;
    const indices = mesh.indices.slice();
    indices[0] = mesh.positions.length;
    for (const tampered of [{ parameterCoordinates }, { indices }]) {
      const report = { ...saved.report!, recordedPatchMesh: { ...mesh, ...tampered } };
      expect(surfaceSnapshotReportShape(report)).toBe(true);
      expect(verifyRecordedSurfacePatchMesh(report)).toMatchObject({ status: "inconsistent" });
    }
    const alteredArea = convergence.rows.map(row => ({ ...row, measured: { ...row.measured, meshArea: 1 } }));
    const altered = { ...saved.report!, convergence: { ...convergence, rows: alteredArea } };
    expect(verifyRecordedSurfacePatchMesh(altered)).toMatchObject({ status: "inconsistent", reason: expect.stringContaining("area") });
    const legacy = roundTrip(model);
    expect(verifyRecordedSurfacePatchMesh(legacy.report!)).toBeNull();
    expect(recordedSurfaceConvergenceCsv(legacy)).toBe(csv);
  }, 15_000);

  it("keeps the recorded flux warning and complete midpoint coverage after portable import", () => {
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1",
      sections: [], recordedSections: 1, omittedSections: 8 });
    const study = computeSurfaceConvergence({ definition, footprint: null, fluxField: { x: "0", y: "0", z: "1-cos(256*pi*x)" },
      chartBounds: { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 } });
    const report = { ...buildSurfaceReport(definition, input.store), convergence: study };
    const snapshot = captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    const saved = readSavedSurfaceSnapshot(imported).snapshot!;
    expect(saved.report?.convergence).toEqual(study);
    const [header, ...records] = recordedSurfaceConvergenceCsv(saved)!.trim().split("\r\n");
    const columns = header.split(",");
    for (const [index, record] of records.entries()) {
      const cells = record.split(",");
      expect(cells[columns.indexOf("flux_qualification")]).toBe("offset-disagreement");
      expect(cells[columns.indexOf("flux_fz")]).toBe("1-cos(256*pi*x)");
      expect(cells[columns.indexOf("signed_flux")]).toBe("");
      expect(Number(cells[columns.indexOf("coverage_flux")])).toBe(study.rows[index].coverage.requested);
    }
    const rows = study.rows.map(row => ({ ...row, flux: { value: 0, covered: row.coverage.requested } }));
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...study, rows } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...study, fluxQualification: undefined } })).toBe(true);
  });

  it("retains signed flux, its field formulas and coverage in portable reports and CSV", () => {
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1",
      sections: [], recordedSections: 1, omittedSections: 8 });
    const fluxField = { x: "0", y: "0", z: "x+y" };
    const study = computeSurfaceConvergence({ definition, footprint: null, fluxField,
      chartBounds: { horizontalMin: 0, horizontalMax: 1, verticalMin: 0, verticalMax: 1 } });
    const report = { ...buildSurfaceReport(definition, input.store), convergence: study };
    const snapshot = captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    const saved = readSavedSurfaceSnapshot(imported).snapshot!;
    expect(saved.report?.convergence).toEqual(study);
    const [header, ...records] = recordedSurfaceConvergenceCsv(saved)!.trim().split("\r\n");
    const columns = header.split(",");
    for (const [index, record] of records.entries()) {
      const cells = record.split(",");
      expect(cells[columns.indexOf("flux_fz")]).toBe(fluxField.z);
      expect(Number(cells[columns.indexOf("signed_flux")])).toBeCloseTo(1, 10);
      expect(Number(cells[columns.indexOf("coverage_flux")])).toBe(study.rows[index].coverage.requested);
    }
    const rows = study.rows.map(row => ({ ...row, flux: { value: 1, covered: row.coverage.requested / 2 } }));
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...study, rows } })).toBe(false);
  });

  it("round-trips an unresolved area study and qualifies its CSV without changing older CSV columns", () => {
    const source = adaptSurfaceDefinition({ id: "snapshot-corrugation", revision: 1, label: "Corrugation", representation: "parametric",
      expressions: { x: "u", y: "v", z: "1-cos(256*pi*u)" }, domain: definition.domain });
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1",
      sections: [], recordedSections: 1, omittedSections: 8 }, undefined, source);
    const convergence = computeSurfaceConvergence({ definition: source, footprint: null });
    const report = { ...buildSurfaceReport(source, input.store), convergence };
    const save = (model: typeof report) => captureSavedSurfaceSnapshot(input.reference, source, input.result, input.store, model);
    const snapshot = save(report);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    const restored = readSavedSurfaceSnapshot(imported).snapshot!;
    const csv = recordedSurfaceConvergenceCsv(restored)!;
    expect(restored.report?.convergence).toEqual(convergence);
    const [header, ...records] = csv.trim().split("\r\n");
    const columns = header.split(",");
    for (const row of records) {
      const cells = row.split(",");
      expect(cells[columns.indexOf("area_qualification")]).toBe("offset-disagreement");
      expect(Number(cells[columns.indexOf("chart_area")])).toBeCloseTo(1, 10);
      for (const name of ["chart_area_change", "mesh_area_change", "mesh_minus_chart_area"]) {
        expect(cells[columns.indexOf(name)]).toBe("");
      }
    }
    const olderSnapshot = save({ ...report, convergence: { ...convergence, areaQualification: undefined } });
    const older = readSavedSurfaceSnapshot(importPortableSurfaceSnapshot(olderSnapshot)).snapshot!;
    expect(recordedSurfaceConvergenceCsv(older)).not.toContain("area_qualification");
    const incompatible = { ...convergence, rows: convergence.rows.map(row => ({ ...row, chartMeshDifference: 0 })) };
    expect(surfaceSnapshotReportShape({ ...report, convergence: incompatible })).toBe(false);
  });

  it("round-trips chart bounds and rejects a saved rectangle outside its source chart", () => {
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 1, omittedSections: 8 });
    const convergence = computeSurfaceConvergence({ definition, footprint: null,
      chartBounds: { horizontalMin: 0.201, horizontalMax: 0.211, verticalMin: 0.4, verticalMax: 0.6 } });
    const report = { ...buildSurfaceReport(definition, input.store), convergence };
    const snapshot = captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    expect(readSavedSurfaceSnapshot(imported).snapshot?.report?.convergence).toEqual(convergence);

    const invalid = { ...report, convergence: { ...convergence, domain: {
      kind: "parameter" as const, u: { min: -0.1, max: 0.211 }, v: { min: 0.4, max: 0.6 },
    } } };
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, invalid)).toThrow(/inconsistent/i);
  });

  it("validates the saved Torus seam and disk evidence against the recorded source and rows", () => {
    const domain = { kind: "parameter", u: { min: -Math.PI, max: Math.PI, periodic: true }, v: { min: -1, max: 1 } } as const;
    const torus = adaptSurfaceDefinition({ id: "snapshot-torus", revision: 1, representation: "parametric", label: "Torus",
      familyId: "torus", expressions: { x: "preset:torus:x", y: "preset:torus:y", z: "preset:torus:z" }, domain });
    const convergence = computeSurfaceConvergence({ definition: torus, footprint: null, chartBounds: {
      horizontalMin: 5 * Math.PI / 6, horizontalMax: -5 * Math.PI / 6, verticalMin: -0.5, verticalMax: 0.5, crossUSeam: true,
    } });
    const report = { ...buildSurfaceReport(torus, createSurfaceAnalysisResultStore()), convergence };
    const seam = convergence.seam!;
    const check = convergence.patchGaussBonnet;
    if (check?.status !== "measured") throw new Error("Missing disk check");
    expect(surfaceSnapshotReportShape(report)).toBe(true);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, patchGaussBonnet: undefined } })).toBe(true);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, patchGaussBonnet: {
      ...check, edgeTerms: { ...check.edgeTerms, vMin: 1 },
    } } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, patchGaussBonnet: {
      ...check, residuals: Array(3).fill(0),
    } } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, patchGaussBonnet: {
      status: "unavailable", reason: "periodic-span",
    } } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, seam: { ...seam, period: 5 } } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, convergence: { ...convergence, seam: { ...seam, end: -2.7 } } })).toBe(false);
    expect(surfaceSnapshotReportShape({ ...report, definition: { ...torus, domain: { ...domain, u: { ...domain.u, min: -2.8, max: 2.8 } } } }))
      .toBe(false);
  });

  it.each(["band", "seam disk", "v-seam disk", "closed shell"] as const)("round-trips an exact Torus %s mesh and protects the saved grid from edits", (shape) => {
    const closed = shape === "closed shell";
    const vSeam = shape === "v-seam disk";
    const fullV = closed || vSeam;
    const vBounds = closed ? Math.PI : Math.PI / 6;
    const torus = adaptSurfaceDefinition({ id: "snapshot-torus", revision: 3, representation: "parametric", label: "Torus",
      familyId: "torus", expressions: { x: "preset:torus:x", y: "preset:torus:y", z: "preset:torus:z" },
      // The old Torus band incorrectly recorded the partial v extent as periodic.
      domain: { kind: "parameter", u: { min: -Math.PI, max: Math.PI, periodic: true },
        v: { min: fullV ? -Math.PI : -1, max: fullV ? Math.PI : 1, periodic: shape !== "seam disk" } } });
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1",
      sections: [], recordedSections: 1, omittedSections: 8 }, undefined, torus);
    const capture = vi.fn<(mesh: SurfaceChartPatchMesh) => void>();
    const chartBounds = vSeam ? {
      horizontalMin: 0, horizontalMax: Math.PI / 2, verticalMin: 5 * Math.PI / 6, verticalMax: -5 * Math.PI / 6, crossVSeam: true as const,
    } : {
      verticalMin: -vBounds, verticalMax: vBounds,
      ...(shape === "seam disk" ? { horizontalMin: 5 * Math.PI / 6, horizontalMax: -5 * Math.PI / 6, crossUSeam: true as const }
        : { horizontalMin: -Math.PI, horizontalMax: Math.PI }),
    };
    const convergence = computeSurfaceConvergence({ definition: torus, footprint: null, chartBounds }, undefined, capture);
    const [[mesh]] = capture.mock.calls;
    const report = { ...buildSurfaceReport(torus, input.store), convergence };
    const save = (recordedPatchMesh?: SurfaceChartPatchMesh) => captureSavedSurfaceSnapshot(
      input.reference, torus, input.result, input.store, { ...report, recordedPatchMesh },
    );
    const legacy = save();
    const snapshot = save(mesh);
    expect(snapshot.length - legacy.length).toBeLessThan(290_000);
    const imported = importPortableSurfaceSnapshot(exportPortableSurfaceSnapshot({ ...input.reference, snapshot }));
    const saved = readSavedSurfaceSnapshot(imported).snapshot!;
    expect(imported.snapshot).toBe(snapshot);
    expect(saved.definition).toEqual(torus);
    expect(saved.report?.definition.domain).toEqual(torus.domain);
    const archived = saved.report!.recordedPatchMesh!;
    expect(archived.stitchedU).toBe(shape === "seam disk" || vSeam ? undefined : true);
    if (vSeam) {
      expect(saved.report?.convergence?.seam).toEqual({ axis: "v", start: 5 * Math.PI / 6, end: -5 * Math.PI / 6, period: 2 * Math.PI });
      expect(archived.bounds.crossVSeam).toBe(true);
      expect(() => save({ ...mesh, bounds: { ...mesh.bounds, crossVSeam: undefined } })).toThrow(/inconsistent/i);
    }
    expect(archived.stitchedV).toBe(closed ? true : undefined);
    expect(() => save({ ...mesh, stitchedV: closed ? undefined : true })).toThrow(/inconsistent/i);
    if (closed) {
      const wrongSeam = mesh.indices.slice();
      wrongSeam[wrongSeam.length - 1] = 62;
      expect(() => save({ ...mesh, indices: wrongSeam })).toThrow(/inconsistent/i);
    }
    for (const key of ["positions", "indices", "parameterCoordinates"] as const) {
      expect(new Uint8Array(archived[key].buffer)).toEqual(new Uint8Array(mesh[key].buffer));
    }
    const savedReport = saved.report!;
    if (closed) {
      expect(savedReport.convergence?.torusVolumeReference).toBe(convergence.torusVolumeReference);
      expect(savedReport.convergence?.rows.map(row => row.signedMeshVolume)).toEqual(convergence.rows.map(row => row.signedMeshVolume));
      const [header, ...csvRows] = recordedSurfaceConvergenceCsv(saved)!.trim().split("\r\n");
      expect(header).toContain("signed_mesh_volume,reference_volume,mesh_minus_reference_volume,relative_volume_error_percent");
      expect(csvRows[2].split(",").slice(-4, -2).map(Number)).toEqual([
        convergence.rows[2].signedMeshVolume, convergence.torusVolumeReference,
      ]);

      const { torusVolumeReference, ...legacyStudy } = convergence;
      const legacyRows = legacyStudy.rows.map(({ signedMeshVolume, ...row }) => row);
      const older = captureSavedSurfaceSnapshot(input.reference, torus, input.result, input.store, {
        ...report, recordedPatchMesh: mesh, convergence: { ...legacyStudy, rows: legacyRows },
      });
      const restored = readSavedSurfaceSnapshot(importPortableSurfaceSnapshot(older)).snapshot!;
      expect(restored.report?.convergence?.torusVolumeReference).toBeUndefined();
      expect(recordedSurfaceConvergenceCsv(restored)).not.toContain("signed_mesh_volume");
      const badReference = { ...convergence, torusVolumeReference: torusVolumeReference! * 2 };
      expect(surfaceSnapshotReportShape({ ...savedReport, convergence: badReference })).toBe(false);

      const verification = verifyRecordedSurfacePatchMesh(savedReport);
      expect(verification?.status).toBe("verified");
      if (verification?.status !== "verified") throw new Error("Missing verified Torus area");
      expect(Math.abs(verification.meshArea - verification.recordedArea)).toBeLessThan(1e-6);

      const rounded = archived.positions.slice();
      rounded[0] += 2 ** -24;
      expect(verifyRecordedSurfacePatchMesh({ ...savedReport, recordedPatchMesh: { ...archived, positions: rounded } })?.status).toBe("verified");

      const doubled = archived.positions.map(coordinate => coordinate * 2);
      expect(verifyRecordedSurfacePatchMesh({ ...savedReport, recordedPatchMesh: { ...archived, positions: doubled } })).toEqual({
        status: "inconsistent", reason: "Vertex position disagrees with the Torus chart at vertex 0.",
      });

      const wrongUV = archived.parameterCoordinates.slice();
      wrongUV[1] = Math.PI;
      expect(verifyRecordedSurfacePatchMesh({ ...savedReport, recordedPatchMesh: { ...archived, parameterCoordinates: wrongUV } })).toEqual({
        status: "inconsistent", reason: "Chart coordinates disagree with the recorded grid at vertex 0.",
      });

      const study = savedReport.convergence!;
      const rows = study.rows.map((row, i) => i === study.rows.length - 1
        ? { ...row, measured: { ...row.measured, meshArea: verification.recordedArea + 1 } } : row);
      expect(verifyRecordedSurfacePatchMesh({ ...savedReport, convergence: { ...study, rows } })).toEqual({
        status: "inconsistent", reason: "Stored triangle area disagrees with the recorded mesh area.",
      });
    } else {
      expect(verifyRecordedSurfacePatchMesh(savedReport)).toBeNull();
    }
    const derived = createMeasuredChartPatchMesh(saved.definition, archived, "independent-copy");
    const opened = createSurfaceMeshForHandoff(derived);
    opened.positions[0] += 1;
    opened.indices![0] += 1;
    expect(archived.positions[0]).toBe(mesh.positions[0]);
    expect(archived.indices[0]).toBe(mesh.indices[0]);
    expect(readSavedSurfaceSnapshot({ ...input.reference, snapshot: legacy }).snapshot?.report?.recordedPatchMesh).toBeUndefined();

    const indices = mesh.indices.slice();
    indices[2] = 0xffffffff;
    expect(() => save({ ...mesh, indices })).toThrow(/inconsistent/i);
    indices[2] = 4;
    expect(() => save({ ...mesh, indices })).toThrow(/inconsistent/i);
    expect(() => save({ ...mesh, bounds: { ...mesh.bounds, verticalMax: 0.6 } })).toThrow(/inconsistent/i);
    expect(() => save({ ...mesh, positions: mesh.positions.slice(1) })).toThrow(/inconsistent/i);
  });

  it("rejects malformed probe and source fields that would be unsafe to render from a portable file", () => {
    const input = fixture();
    for (const data of [{ ...probe, normalCurvature: { ...probe.normalCurvature, angleDeg: {} } },
      { ...probe, classification: {} }, { ...probe, domainCoordinate: { kind: "uv", u: "invalid", v: 1 } }]) {
      const result = { ...input.result, payload: { ...input.result.payload!, data } } as unknown as typeof input.result;
      expect(() => captureSavedSurfaceSnapshot(input.reference, definition, result, input.store)).toThrow(/inconsistent/i);
    }
    expect(() => captureSavedSurfaceSnapshot(input.reference, { ...definition, units: { ...definition.units, length: {} } } as any,
      input.result, input.store)).toThrow(/inconsistent/i);
  });

  it("persists only artifact descriptors and ignores unverified hydrated data on document load", () => {
    const reference = archive();
    const snapshotArtifact = { version: 1, id: `sha256:${"a".repeat(64)}`, byteLength: 9000, encoding: "math3d.surface-snapshot-json.v1" } as const;
    const document = createSurfaceAnalysisWorkspaceDocument({ savedResults: [{ ...reference, snapshotArtifact }] });
    const serialized = serializeSurfaceAnalysisWorkspace(document);
    expect(serialized).not.toContain('"snapshot":');
    expect(parseSurfaceAnalysisWorkspace(serialized).savedResults[0]).toMatchObject({ snapshotArtifact });
    expect(parseSurfaceAnalysisWorkspace(JSON.stringify(document)).savedResults[0].snapshot).toBeUndefined();
    expect(() => parseSurfaceAnalysisWorkspace(JSON.stringify({ ...document, savedResults: [{ ...reference, snapshotArtifact: { ...snapshotArtifact, id: "file:///outside" } }] }))).toThrow(/receipt/i);
  });

  it("round-trips an immutable probe with its original angle, coordinates, source and signed zero", () => {
    const reference = archive();
    const restored = parseSurfaceAnalysisWorkspace(serializeSurfaceAnalysisWorkspace(createSurfaceAnalysisWorkspaceDocument({ savedResults: [reference] })));
    const recovered = readSavedSurfaceSnapshot(restored.savedResults[0]);
    expect(recovered.error).toBeNull();
    expect(recovered.snapshot?.result.payload?.data).toEqual(probe);
    expect(Object.is((recovered.snapshot!.result.payload!.data as typeof probe).position[2], -0)).toBe(true);
    expect(recovered.snapshot?.definition).toEqual(definition);
    expect(recovered.snapshot?.result.parameters).toEqual(fixture().result.parameters);
  });

  it("isolates saved curve geometry and parameters from later changes and sibling layers", () => {
    const layer = createSurfaceCurveLayer({ definition, layerKind: "geodesic", parameters: { seed: [0.1, 0.7], tolerance: 1e-8 },
      polylines: [[[0, 0, 0], [1, 2, 3]]], parameterPolylines: [[[0, 0], [1, 1]]] });
    const other = createSurfaceCurveLayer({ definition, layerKind: "level", polylines: [] });
    const input = fixture("surface-curves", { kind: "curve-layers", layers: [layer, other] }, layer.layerId);
    const reference = archive(input);
    (layer.polylines[0][1] as number[])[0] = 999;
    const data = readSavedSurfaceSnapshot(reference).snapshot!.result.payload!.data;
    expect(data.kind).toBe("curve-layers");
    if (data.kind !== "curve-layers") throw Error("Missing layer");
    expect(data.layers).toHaveLength(1);
    expect(data.layers[0].polylines[0][1]).toEqual([1, 2, 3]);
    expect(data.layers[0].parameters).toEqual({ seed: [0.1, 0.7], tolerance: 1e-8 });
  });

  it("preserves feature confidence typed arrays and empty layers", () => {
    // Float32 byte counts exercise empty, double, single and absent base64 padding.
    for (const count of [0, 1, 2, 3]) {
      const points = Array.from({ length: count }, (_, index) => [index, index, 0] as const);
      const layer = createSurfaceFeatureLayer({ definition, layerKind: "umbilic", points,
        confidence: points.map((_, index) => 0.125 * (index + 1)) });
      const ref = archive(fixture("surface-features", { kind: "feature-layers", layers: [layer] }, layer.layerId));
      const data = readSavedSurfaceSnapshot(ref).snapshot!.result.payload!.data;
      expect(data.kind === "feature-layers" && data.layers[0].confidence).toEqual(layer.confidence);
    }
  });

  it("retains the complete report, omissions and exact floating array bytes, including NaNs and subviews", () => {
    let { store } = fixture();
    const field = createSurfaceCurvatureField({ sampleCount: 2, K: [1, Number.NaN], H: [-0, Number.NaN], k1: [1, Number.NaN], k2: [1, Number.NaN] });
    const backing = new Float64Array([999, 0.125, Number.NaN, 888]);
    field.gaussianCurvature = backing.subarray(1, 3);
    store = publishSurfaceAnalysisResult({ store, registry,
      request: createSurfaceAnalysisRequest({ requestId: "field", kind: "curvature-field", definition, domain: "surface", method: "surface-sampling" }),
      payload: createSurfaceCurvaturePayload({ definition, method: "surface-sampling", field }), now: 30 });
    const report = buildSurfaceReport(definition, store);
    const input = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 2, omittedSections: 7 }, undefined);
    const reference = { ...input.reference, snapshot: captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report) };
    const snapshot = readSavedSurfaceSnapshot(reference).snapshot!;
    expect(snapshot.report).toEqual(report);
    expect(snapshot.report!.curvature!.gaussianCurvature).toBeInstanceOf(Float64Array);
    expect(Array.from(new Uint8Array(snapshot.report!.curvature!.gaussianCurvature.buffer))).toEqual(Array.from(new Uint8Array(backing.buffer, 8, 16)));
    expect(snapshot.report!.sections.some(section => section.status === "unavailable")).toBe(true);
    const reportView = { field: "H", palette: "grayscale", rangeMode: "percentile", range: { min: -2, max: 3 }, viewerImage: null } as const;
    const withView = captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report, reportView);
    expect(readSavedSurfaceSnapshot({ ...input.reference, snapshot: withView }).snapshot?.reportView).toEqual(reportView);
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, input.result, input.store, report,
      { ...reportView, viewerImage: "https://example.com/image.png" })).toThrow(/inconsistent/i);
  });

  it("rejects corruption, unsupported schemas and binding a snapshot to another target or revision", () => {
    const reference = archive();
    for (const snapshot of ["{", JSON.stringify({ ...JSON.parse(reference.snapshot!), version: 2 }),
      reference.snapshot!.replace("Plane", "Other"), "x".repeat(MAX_SURFACE_SNAPSHOT_CHARACTERS + 1)]) {
      expect(readSavedSurfaceSnapshot({ ...reference, snapshot })).toMatchObject({ snapshot: null, error: expect.any(String) });
    }
    expect(readSavedSurfaceSnapshot({ ...reference, targetId: "other" }).snapshot).toBeNull();
    expect(readSavedSurfaceSnapshot({ ...reference, identity: { ...reference.identity, surfaceRevision: 4 } }).snapshot).toBeNull();
    // A reference object's mutated binding must invalidate the decoded cache too.
    expect(readSavedSurfaceSnapshot(reference).snapshot).not.toBeNull();
    reference.targetId = "other";
    expect(readSavedSurfaceSnapshot(reference).snapshot).toBeNull();
  });

  it("rejects stale inputs, missing targets and oversized snapshots before saving", () => {
    const input = fixture();
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, { ...input.result, state: "stale" }, input.store)).toThrow(/current/i);
    expect(() => captureSavedSurfaceSnapshot({ ...input.reference, targetId: "missing" }, definition, input.result, input.store)).toThrow(/inconsistent/i);
    const large = { ...input.result, backend: "x".repeat(MAX_SURFACE_SNAPSHOT_CHARACTERS) };
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, large, input.store)).toThrow(/limit/i);
    const collision = { ...input.result, parameters: { nested: { $surfaceNumber: "NaN" } } };
    expect(() => captureSavedSurfaceSnapshot(input.reference, definition, collision, input.store)).toThrow();
  });

  it("acknowledges storage only after a successful durable write and preserves old references on quota failure", () => {
    const reference = archive();
    const document = createSurfaceAnalysisWorkspaceDocument({ savedResults: [{ ...reference, id: "previous" }] });
    let stored = "";
    const next = persistSavedSurfaceReference(document, reference, "key", { setItem: (_key, value) => { stored = value; } });
    expect(parseSurfaceAnalysisWorkspace(stored)).toEqual(next);
    expect(document.savedResults).toHaveLength(1);
    expect(() => persistSavedSurfaceReference(document, reference, "key", { setItem: () => { throw new DOMException("Quota exceeded", "QuotaExceededError"); } })).toThrow(/quota/i);
    expect(document.savedResults[0].id).toBe("previous");
    expect(readSavedSurfaceSnapshot({ ...reference, snapshot: undefined })).toEqual({ snapshot: null, error: null });
  });
});
