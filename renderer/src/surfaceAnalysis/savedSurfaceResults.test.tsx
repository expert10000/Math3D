import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { analysisResultKey } from "../analysis/resultStore";
import { SurfaceSavedResultsPanel } from "../components/SurfaceSavedResultsPanel";
import type { SurfaceAnalysisPayload, SurfaceResultKind } from "./contracts";
import { adaptSurfaceDefinition, createSurfaceAnalysisRegistry, createSurfaceAnalysisRequest, createSurfaceAnalysisResultStore,
  getSurfaceAnalysisResult, invalidateSurfaceAnalysisResult, publishSurfaceAnalysisResult } from "./infrastructure";
import { createSurfaceAnalysisWorkspaceDocument, parseSurfaceAnalysisWorkspace, serializeSurfaceAnalysisWorkspace, type SavedSurfaceResultReference } from "./persistence";
import { qualifySavedSurfaceResult, surfaceResultReceipt } from "./savedSurfaceResults";
import { captureSavedSurfaceSnapshot } from "./savedSurfaceSnapshot";
import { createSurfaceLocalProbe } from "./surfaceProbe";
import { buildSurfaceReport } from "./surfaceReport";
import { computeSurfaceConvergence } from "./surfaceConvergence";
import { recordedSurfaceConvergenceCsv } from "./surfaceConvergenceCsv";
import { SurfaceSavedSnapshotInspector } from "../components/SurfaceSavedSnapshotInspector";

const definition = adaptSurfaceDefinition({ id: "plane", revision: 7, label: "Plane", representation: "parametric",
  expressions: { x: "u", y: "v", z: "0" }, domain: { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } } });
const registry = createSurfaceAnalysisRegistry();
const payload = (data: object) => ({ version: 1, surfaceId: definition.identity.surfaceId, surfaceRevision: 7,
  representation: definition.representation, method: "surface-sampling", units: definition.units,
  orientation: definition.orientation, warnings: [], data }) as SurfaceAnalysisPayload;
const fixture = (kind: SurfaceResultKind = "curvature-field", data = { kind: "curvature" } as object) => {
  let store = publishSurfaceAnalysisResult({ store: createSurfaceAnalysisResultStore(), registry,
    request: createSurfaceAnalysisRequest({ requestId: "source", kind: "surface-definition", definition, domain: "surface", method: "surface-sampling" }),
    payload: payload({ kind: "summary", values: {} }), now: 10 });
  store = publishSurfaceAnalysisResult({ store, registry,
    request: createSurfaceAnalysisRequest({ requestId: "result", kind, definition,
      domain: kind === "surface-probe" ? "point" : kind === "chart-diagnostics" ? "chart" : kind === "surface-curves" ? "curve" : "surface", method: "surface-sampling" }),
    payload: payload(data), now: 20 });
  const result = getSurfaceAnalysisResult(store, definition.identity, kind)!;
  const reference: SavedSurfaceResultReference = { id: "saved", kind, variant: "default", identity: definition.identity,
    resultKey: analysisResultKey(definition.identity, kind), label: "Saved Plane", visible: true, resultReceipt: surfaceResultReceipt(result) };
  return { store, result, reference };
};

describe("Saved Surface result qualification", () => {
  it.each(["curvature-field", "chart-diagnostics"])("offers inspection only for exact saved %s computations with current dependencies", kind => {
    const { store, reference } = fixture(kind, { kind: kind === "chart-diagnostics" ? "chart" : "curvature" });
    expect(qualifySavedSurfaceResult(reference, definition, store)).toMatchObject({ status: "current", canInspect: true, canRecompute: true });
    const invalidated = invalidateSurfaceAnalysisResult(store, definition.identity, "surface-definition", "default", 30);
    expect(qualifySavedSurfaceResult(reference, definition, invalidated)).toMatchObject({ canInspect: false, canRecompute: true });
  });

  it("keeps cold-reloaded and legacy references as metadata", () => {
    const { store, reference } = fixture();
    const legacy = { ...reference, resultReceipt: undefined };
    for (const [saved, results] of [[reference, createSurfaceAnalysisResultStore()], [legacy, store]] as const) {
      expect(qualifySavedSurfaceResult(saved, definition, results)).toMatchObject({ status: "reference-only", canInspect: false, canRecompute: true });
    }
  });

  it.each(["resultVersion", "updatedAt", "parameterHash"] as const)("does not substitute a changed %s in the same result slot", field => {
    const { store, reference, result } = fixture();
    const changed = { ...store, entries: { ...store.entries, [reference.resultKey]: { ...result,
      [field]: field === "parameterHash" ? "different-settings" : result[field] as number + 1 } } };
    expect(qualifySavedSurfaceResult(reference, definition, changed)).toMatchObject({ status: "reference-only", canInspect: false });
  });

  it("does not act on another Surface or revision, or inconsistent result keys/identities", () => {
    const { store, reference } = fixture();
    for (const identity of [{ ...reference.identity, surfaceId: "other" }, { ...reference.identity, surfaceRevision: 8 },
      { ...reference.identity, representation: "explicit" as const }, { ...reference.identity, key: "another-key" }]) {
      expect(qualifySavedSurfaceResult({ ...reference, identity }, definition, store)).toMatchObject({ canInspect: false, canRecompute: false });
    }
    expect(qualifySavedSurfaceResult({ ...reference, resultKey: "wrong" }, definition, store)).toMatchObject({ canInspect: false, canRecompute: false });
  });

  it("requires the exact saved probe target even when the default slot and receipt match", () => {
    const { store, reference } = fixture("surface-probe", { kind: "local-probe", probeId: "probe-new" });
    expect(qualifySavedSurfaceResult({ ...reference, targetId: "probe-new" }, definition, store)).toMatchObject({ canInspect: true, canRecompute: false });
    for (const targetId of [undefined, "probe-old"]) {
      expect(qualifySavedSurfaceResult({ ...reference, targetId }, definition, store)).toMatchObject({ canInspect: false, canRecompute: false });
    }
  });

  it("requires the saved layer to remain present and qualified", () => {
    const { store, reference } = fixture("surface-curves", { kind: "curve-layers", layers: [{ layerId: "layer-new", identity: definition.identity }] });
    expect(qualifySavedSurfaceResult({ ...reference, targetId: "layer-new" }, definition, store)).toMatchObject({ canInspect: true });
    expect(qualifySavedSurfaceResult({ ...reference, targetId: "layer-old" }, definition, store)).toMatchObject({ canInspect: false });
  });

  it("does not offer default recovery for unknown variants or unsupported payload views", () => {
    const { store, reference } = fixture();
    const variant = { ...reference, variant: "custom", resultKey: analysisResultKey(reference.identity, reference.kind, "custom") };
    expect(qualifySavedSurfaceResult(variant, definition, store)).toMatchObject({ canInspect: false, canRecompute: false });
    const report = fixture("surface-report", { kind: "report" });
    expect(qualifySavedSurfaceResult(report.reference, definition, report.store)).toMatchObject({ canInspect: false, canRecompute: false });
  });

  it("round-trips compact receipts and targets without storing numerical arrays", () => {
    const { reference } = fixture();
    const document = createSurfaceAnalysisWorkspaceDocument({ savedResults: [{ ...reference, targetId: "target" }] });
    expect(parseSurfaceAnalysisWorkspace(serializeSurfaceAnalysisWorkspace(document))).toEqual(document);
  });

  it.each([{ resultVersion: 0 }, { resultVersion: 1.5 }, { updatedAt: null }, { updatedAt: -1 }, { parameterHash: {} }])(
    "rejects malformed optional computation receipts: %j", patch => {
      const { reference } = fixture();
      expect(() => parseSurfaceAnalysisWorkspace(JSON.stringify({ version: 1, definitions: [],
        savedResults: [{ ...reference, resultReceipt: { ...reference.resultReceipt, ...patch } }] }))).toThrow(/receipt/i);
    },
  );

  it("rejects ambiguous duplicate IDs and malformed optional targets", () => {
    const { reference } = fixture();
    for (const savedResults of [[reference, reference], [{ ...reference, targetId: {} }]]) {
      expect(() => parseSurfaceAnalysisWorkspace(JSON.stringify({ version: 1, definitions: [], savedResults }))).toThrow(/receipt/i);
    }
  });
});

describe("Saved Surface results UI", () => {
  it("recovers an exact saved probe after reload or source replacement without using the live slot", () => {
    const probe = createSurfaceLocalProbe({ probeId: "saved-point", domainCoordinate: { kind: "uv", u: 0.1, v: 0.9 },
      position: [1, 2, 3], normal: [0, 0, 1], principalCurvatures: [2, -1] }, 73);
    const { store, result, reference } = fixture("surface-probe", probe);
    reference.targetId = probe.probeId;
    reference.snapshot = captureSavedSurfaceSnapshot(reference, definition, result, store);
    const other = { ...definition, identity: { ...definition.identity, surfaceId: "other", key: "other@1", surfaceRevision: 1 } };
    expect(qualifySavedSurfaceResult(reference, other, createSurfaceAnalysisResultStore())).toMatchObject({ status: "snapshot", canInspect: true, canRecompute: false });
    const html = renderToStaticMarkup(<SurfaceSavedResultsPanel definition={other} store={createSurfaceAnalysisResultStore()}
      references={[reference]} selectedSnapshot={reference} onInspect={() => {}} onRecompute={() => {}} onForget={() => {}} />);
    expect(html).toContain('data-testid="surface-saved-snapshot"');
    expect(html).toContain("Position: 1, 2, 3");
    expect(html).toContain("Angle: 73°");
    expect(html).toContain("Export exact snapshot JSON");
    expect(html).not.toContain("Pin probe");
    expect(qualifySavedSurfaceResult({ ...reference, snapshot: "broken" }, definition, store)).toMatchObject({ status: "reference-only", canInspect: false });
  });

  it("reopens a complete saved report with recorded display settings and disabled live actions", () => {
    const { store, result, reference } = fixture("surface-report", { kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 0, omittedSections: 9 });
    const report = buildSurfaceReport(definition, store);
    reference.snapshot = captureSavedSurfaceSnapshot(reference, definition, result, store, report,
      { field: "H", palette: "grayscale", rangeMode: "percentile", range: null, viewerImage: null });
    const html = renderToStaticMarkup(<SurfaceSavedSnapshotInspector reference={reference} onClose={() => {}} />);
    expect(html).toContain('data-testid="surface-analysis-report"');
    const savedReportFieldset = html.match(/<fieldset\b[^>]*aria-label="Read-only saved report"[^>]*>/)?.[0];
    expect(savedReportFieldset).toContain('disabled=""');
    expect(html).toContain("Section statuses and display settings below were recorded at save time");
    expect(html).toContain('<option selected="">H</option>');
    expect(html).toContain("No convergence study recorded.");
    expect(html).not.toContain("Surface convergence by resolution");
    expect(html).not.toContain("Download convergence CSV");
    expect(html).toContain("Complete saved data and provenance");
  });

  it("shows recorded convergence evidence and warnings without live controls", () => {
    const { store, result, reference } = fixture("surface-report", {
      kind: "report", schema: "math3d.surface-report/v1", sections: [], recordedSections: 1, omittedSections: 8,
    });
    const convergence = computeSurfaceConvergence({ definition, footprint: null });
    const updated = publishSurfaceAnalysisResult({ store, registry,
      request: createSurfaceAnalysisRequest({ requestId: "convergence", kind: "surface-convergence", definition, domain: "surface", method: "composite" }),
      payload: { ...payload(convergence), method: "composite", warnings: ["Recorded convergence warning."] }, now: 30 });
    const report = buildSurfaceReport(definition, updated);
    reference.snapshot = captureSavedSurfaceSnapshot(reference, definition, result, updated, report);
    const html = renderToStaticMarkup(<SurfaceSavedSnapshotInspector reference={reference} onClose={() => {}} />);
    expect(html).toContain("<summary>Recorded convergence</summary>");
    expect(html).toContain("Surface convergence by resolution");
    expect(html).toContain("Download convergence CSV");
    expect(html).toContain("Whole recorded domain");
    expect(html).toContain('<ul aria-label="Recorded convergence warnings"><li>Recorded convergence warning.</li></ul>');
    expect(html).not.toContain("Compare resolutions");
    expect(html).not.toContain("Compare selected region");
  });

  it("exports unrounded numbers, signed changes, blank unavailable cells and escaped metadata", () => {
    const { store, result } = fixture("surface-report");
    const report = buildSurfaceReport(definition, store);
    const study = computeSurfaceConvergence({ definition, footprint: null });
    const first = study.rows[0];
    const row = {
      ...first,
      measured: { area: 1.2345678901234567, meshArea: 0, gaussian: null, mean: NaN },
      change: { area: -0.12345678901234567, meshArea: -0, gaussian: null, mean: null },
    };
    const csv = recordedSurfaceConvergenceCsv({ version: 1, definition, result, report: {
      ...report, convergence: { ...study, rows: [row], reference: { area: 1, gaussian: 0, label: '=label with "quotes", detail' } },
    } });
    expect(csv).not.toBeNull();
    const [header, value, end] = csv!.split("\r\n");
    const columns = header.split(",");
    const values = value.split(","); // The quoted label is the final cell.
    const cell = (name: string) => values[columns.indexOf(name)];
    expect(cell("chart_area")).toBe("1.2345678901234567");
    expect(cell("mesh_area")).toBe("0");
    expect(cell("gaussian_integral")).toBe("");
    expect(cell("mean_integral")).toBe("");
    expect(cell("chart_area_change")).toBe("-0.12345678901234566");
    expect(cell("mesh_area_change")).toBe("-0");
    expect(value).toContain(`,"'=label with ""quotes"", detail"`);
    expect(end).toBe("");
    expect(recordedSurfaceConvergenceCsv({ version: 1, definition, result, report })).toBeNull();
  });

  it("explains recovery limits and disables unsafe actions while retaining forget", () => {
    const { store, reference } = fixture();
    const html = renderToStaticMarkup(<SurfaceSavedResultsPanel definition={definition} store={store}
      references={[reference, { ...reference, id: "old", resultReceipt: undefined },
        { ...reference, id: "foreign", identity: { ...reference.identity, surfaceId: "other" } }]}
      onInspect={() => {}} onRecompute={() => {}} onForget={() => {}} />);
    expect(html).toContain("Saved results (3)");
    expect(html).toContain('data-status="current"');
    expect(html).toContain('data-status="reference-only"');
    expect(html).toContain('data-status="different-surface"');
    expect(html.match(/disabled=""/g)).toHaveLength(3);
    expect(html.match(/>Forget reference</g)).toHaveLength(3);
    expect(html).toContain("save again to update the reference");
  });
});
