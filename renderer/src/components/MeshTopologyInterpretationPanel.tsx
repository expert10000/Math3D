import { useLayoutEffect, useRef, useState } from "react";
import type { MeshDocument } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import type { MeshTopologyBoundaryLoop, MeshTopologyInspectorDetails, MeshTopologyNonManifoldEdge } from "../mesh/topologyInspector";
import { MAX_BOUNDARY_CAP_EDGES } from "../mesh/planarBoundaryCap";
import type { PlanarCapCrossingCheck } from "../mesh/usePlanarCapCrossingCheck";
import type { MeshDiagnosticsAnalysisPayload } from "../mesh/analysisResultStore";
import type { FastPreviewProxyAlgorithm } from "../mesh/fastPreviewProxy";
import { compareMeshTopologyInWorker, type MeshTopologyComparison, type MeshTopologyComparisonCounts } from "../mesh/meshTopologyComparison";
import { MeshComponentInspectionPanel, type MeshComponentInspectionControls } from "./MeshComponentInspectionPanel";
import { MeshVertexSplitPanel, type MeshVertexSplitControls } from "./MeshVertexSplitPanel";

export type MeshTopologyFastPreview = {
  algorithm: FastPreviewProxyAlgorithm;
  fullMesh: SurfaceMeshData;
};

export type MeshTopologyEditControls = {
  components: MeshComponentInspectionControls;
  reportedCrossing?: { firstFace: number; secondFace: number; recordedRevision: number | null; onClear: () => void };
  vertexSplit: MeshVertexSplitControls;
  faceRepair: {
    selectedFaceOrdinal: number | null;
    onRemove?: () => void;
  };
  boundaryCap: {
    onPreview?: (loop: MeshTopologyBoundaryLoop | null) => void;
    activeLoop?: MeshTopologyBoundaryLoop;
    triangleCount?: number;
    crossingCheck: PlanarCapCrossingCheck | null;
    onApply?: () => void;
  };
  undo: { label: string; run: () => void } | null;
  feedback?: { message: string; error?: boolean };
};

type ComparisonScope = "active" | "full";
const BOUNDARY_LOOP_PAGE_SIZE = 32;

type RecordedInterpretation = {
  mesh: SurfaceMeshData;
  sourceId: string;
  revision: number;
  structuralHash: string;
  checksum: string;
  previewAlgorithm: FastPreviewProxyAlgorithm | null;
  comparison: MeshTopologyComparison;
};

const counts = (details: MeshTopologyComparisonCounts, boundaryLoopCount: number) => (
  <div style={{ display: "grid", gap: 3 }}>
    <div>Vertices {details.vertexCount} · Faces {details.faceCount} · Edges {details.edgeCount}</div>
    <div>Boundary edges {details.boundaryEdgeCount} · Boundary loops {boundaryLoopCount} · Non-manifold edges {details.nonManifoldEdgeCount} · Components {details.connectedComponentCount}</div>
    <div>Manifold {details.manifold ? "yes" : "no"} · Non-manifold vertices {details.nonManifoldVertexCount} · Closed {details.closed ? "yes" : "no"} · Watertight {details.watertight ? "yes" : "no"}</div>
  </div>
);

const inputFaceCount = ({ positions, indices }: SurfaceMeshData) =>
  Math.floor(indices?.length ? indices.length / 3 : positions.length / 9);

const previewMethodLabel = (algorithm: FastPreviewProxyAlgorithm) =>
  algorithm === "triangle-sample" ? "Triangle sample" : "Connected cluster approximation";

function capCrossingFeedback(check: PlanarCapCrossingCheck) {
  if (check.kind === "checking") return { message: "Checking cap triangles against the indexed source…" };
  if (check.kind === "error") return { blocked: true, message: `Cap crossing check failed. ${check.message}` };
  const { count, examples, complete, checkedPairs, totalPairs, coplanarOverlap } = check.result;
  const coverage = `${checkedPairs.toLocaleString()} of ${totalPairs.toLocaleString()} face pairs checked`;
  const findings: string[] = [];
  const prefix = complete ? "" : "At least ";
  if (count > 0) {
    const crossingCount = `${count.toLocaleString()} proper ${count === 1 ? "crossing" : "crossings"}`;
    const first = examples[0];
    findings.push(`${prefix}${crossingCount} with the source mesh.${first ? ` First blocking source face f${first.secondFace}.` : ""}`);
  }
  if (coplanarOverlap.count > 0) {
    const { count, firstSourceFace } = coplanarOverlap;
    const face = firstSourceFace === null ? "" : ` First overlapping source face f${firstSourceFace}.`;
    findings.push(`${prefix}${count.toLocaleString()} coplanar ${count === 1 ? "overlap" : "overlaps"} with the source mesh.${face}`);
  }
  if (findings.length) return { blocked: true, message: findings.join(" ") };
  if (!complete) return { blocked: true, message: `Cap crossing check incomplete (${coverage}).` };
  return { message: `No proper crossings or coplanar overlaps (${coverage}).` };
}

export function MeshTopologyInterpretationPanel({
  mesh, inspectionSource, fastPreview, document, indexed, diagnostics, inspectedEdge, onInspectEdge, edit, onSaveFullMeshCopy,
}: {
  mesh: SurfaceMeshData | null;
  inspectionSource: SurfaceMeshData | null;
  fastPreview: MeshTopologyFastPreview | null;
  document: MeshDocument | null;
  indexed: MeshTopologyInspectorDetails | null;
  diagnostics: MeshDiagnosticsAnalysisPayload | null;
  inspectedEdge: MeshTopologyNonManifoldEdge | null;
  onInspectEdge: (edge: MeshTopologyNonManifoldEdge | null, faceOrdinal?: number) => void;
  edit: MeshTopologyEditControls;
  onSaveFullMeshCopy: (source: SurfaceMeshData) => Promise<string>;
}) {
  const { faceRepair, boundaryCap } = edit;
  const capFeedback = boundaryCap.crossingCheck ? capCrossingFeedback(boundaryCap.crossingCheck) : null;
  const [toleranceText, setToleranceText] = useState("0.000001");
  const [results, setResults] = useState<Partial<Record<ComparisonScope, RecordedInterpretation>>>({});
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "running" | "cancelled">("idle");
  const [capPage, setCapPage] = useState(0);
  const [copySave, setCopySave] = useState<{
    source: SurfaceMeshData;
    status: "saving" | "saved" | "error";
    message: string;
  } | null>(null);
  const active = useRef<AbortController | null>(null);
  const sourceId = document?.identity.id;
  const revision = document?.identity.revision;
  const structuralHash = document?.identity.structuralHash;
  const checksum = document?.source.resource.checksum;
  const parsedTolerance = Number(toleranceText);
  const tolerance = toleranceText.trim() !== "" && Number.isFinite(parsedTolerance) && parsedTolerance >= 0
    ? parsedTolerance : null;
  const fullMesh = fastPreview?.fullMesh ?? null;
  const currentCopySave = fullMesh === copySave?.source ? copySave : null;

  const saveFullMeshCopy = async (source: SurfaceMeshData) => {
    setCopySave({ source, status: "saving", message: "Saving full mesh copy…" });
    try {
      const message = await onSaveFullMeshCopy(source);
      setCopySave({ source, status: "saved", message });
    } catch (error) {
      setCopySave({ source, status: "error", message: `Full mesh copy could not be saved. ${(error as Error).message}` });
    }
  };

  // Cancel when a different source or tolerance commits, before an obsolete
  // worker completion can be presented as the current comparison.
  useLayoutEffect(() => {
    setStatus("idle");
    setError(null);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [mesh, fullMesh, inspectionSource, sourceId, revision, structuralHash, checksum, tolerance]);
  useLayoutEffect(() => setCapPage(0), [mesh, sourceId, revision]);

  const sourceChanged = (recorded: RecordedInterpretation, target: SurfaceMeshData | null) => (
    recorded.mesh !== target ||
    recorded.sourceId !== sourceId ||
    recorded.revision !== revision ||
    recorded.structuralHash !== structuralHash ||
    recorded.checksum !== checksum
  );
  const isHistorical = (recorded: RecordedInterpretation, target: SurfaceMeshData | null) =>
    sourceChanged(recorded, target) || recorded.comparison.tolerance !== tolerance;
  const activeComparison = results.active;
  const activeWorkerIndexed = activeComparison && !sourceChanged(activeComparison, mesh)
    ? activeComparison.comparison.indexedSource : null;
  const activeIndexed = indexed ?? activeWorkerIndexed;
  const closedLoops = boundaryCap.onPreview ? indexed?.boundaryLoops.filter(loop => loop.closed) ?? [] : [];
  const capPageStart = capPage * BOUNDARY_LOOP_PAGE_SIZE;
  const capPageEnd = Math.min(capPageStart + BOUNDARY_LOOP_PAGE_SIZE, closedLoops.length);
  const closedSolidSuitability = !activeIndexed ? "unknown" :
    activeIndexed.nonManifoldEdgeCount > 0 || !activeIndexed.manifold ? "no — non-manifold topology" :
    activeIndexed.boundaryEdgeCount > 0 || !activeIndexed.closed ? "no — open boundary" :
    !activeIndexed.watertight ? "no — not watertight" : "candidate — confirm with full validation";
  const trianglesValid = diagnostics ?
    diagnostics.trianglesValid && diagnostics.invalidVertexCount === 0 && diagnostics.invalidFaceCount === 0 && diagnostics.degenerateTriangleCount === 0 : null;
  const selfIntersectionStatus = !diagnostics ? "unknown" :
    !diagnostics.selfIntersection.checked ? "not checked" :
    `${diagnostics.selfIntersection.suspectedPairs} suspected pair${diagnostics.selfIntersection.suspectedPairs === 1 ? "" : "s"} (sampled${diagnostics.selfIntersection.truncated ? ", truncated" : ""})`;

  const requestComparison = async (scope: ComparisonScope) => {
    if (tolerance === null) {
      setError("Enter a finite, non-negative tolerance.");
      return;
    }
    const source = scope === "full" ? fullMesh : mesh;
    if (!source || !document || active.current) return;
    const request = new AbortController();
    active.current = request;
    setStatus("running");
    setError(null);
    try {
      const comparison = await compareMeshTopologyInWorker(source, tolerance, request.signal, source === inspectionSource);
      if (active.current !== request) return;
      const result: RecordedInterpretation = {
        mesh: source,
        sourceId: document.identity.id,
        revision: document.identity.revision,
        structuralHash: document.identity.structuralHash,
        checksum: document.source.resource.checksum,
        previewAlgorithm: scope === "active" ? fastPreview?.algorithm ?? null : null,
        comparison,
      };
      setResults(previous => ({ ...previous, [scope]: result }));
    } catch (cause) {
      if (active.current === request) {
        setError(cause instanceof Error ? cause.message : "Topology comparison failed.");
      }
    } finally {
      if (active.current === request) {
        active.current = null;
        setStatus("idle");
      }
    }
  };
  const cancelComparison = () => {
    active.current?.abort();
    active.current = null;
    setStatus("cancelled");
  };

  const renderSpatialWeld = (recorded: RecordedInterpretation | undefined, target: SurfaceMeshData | null, scope: ComparisonScope) => {
    if (!recorded) return <div>Not computed. Request a comparison to interpret coincident positions.</div>;
    const { comparison } = recorded;
    return <>
      {isHistorical(recorded, target) && <div>Historical interpretation: source or tolerance changed. Request a new comparison for the active mesh.</div>}
      <div>Method {comparison.method} · tolerance {comparison.tolerance}</div>
      {scope === "active" && !recorded.previewAlgorithm
        ? <div>Source {recorded.sourceId} · revision {recorded.revision} · resource {recorded.checksum}</div>
        : <div>Compared {recorded.mesh.label} · {inputFaceCount(recorded.mesh).toLocaleString()} input faces
          {recorded.previewAlgorithm && ` · ${previewMethodLabel(recorded.previewAlgorithm)}`}</div>}
      {counts(comparison.spatialWeld, comparison.spatialWeld.boundaryLoopCount)}
      <div>Merged vertices {comparison.mergedVertexCount} · Collapsed faces {comparison.collapsedFaceCount}</div>
    </>;
  };
  const renderIndexedEdges = (recorded: RecordedInterpretation | undefined, target: SurfaceMeshData | null, scope: ComparisonScope) => {
    if (!recorded || !target || target !== inspectionSource || sourceChanged(recorded, target)) return null;
    const { indexedNonManifoldEdges, indexedSource } = recorded.comparison;
    if (!indexedNonManifoldEdges.length) return null;
    return <details data-testid={`mesh-topology-${scope}-defects`}>
      <summary>Inspect nonmanifold edges</summary>
      <p>Showing {indexedNonManifoldEdges.length.toLocaleString()} of {indexedSource.nonManifoldEdgeCount.toLocaleString()} {scope === "full" ? "full-mesh edges" : "indexed source edges"}.</p>
      <ul style={{ maxHeight: 180, overflow: "auto", paddingInlineStart: 20 }}>
        {indexedNonManifoldEdges.map(edge => <li key={`${edge.a}-${edge.b}`}>
          <button type="button" aria-pressed={edge.a === inspectedEdge?.a && edge.b === inspectedEdge.b}
            onClick={() => onInspectEdge(edge)}>
            v{edge.a}–v{edge.b} · {edge.incidentFaceCount.toLocaleString()} incident faces
          </button>
        </li>)}
      </ul>
      {inspectedEdge && <div>
        <span role="status">{faceRepair.selectedFaceOrdinal === null
          ? `Highlighting v${inspectedEdge.a}–v${inspectedEdge.b} and ${inspectedEdge.incidentPositions.length / 9} of ${inspectedEdge.incidentFaceCount} source triangles.`
          : `Highlighting v${inspectedEdge.a}–v${inspectedEdge.b} and source triangle f${faceRepair.selectedFaceOrdinal}.`}</span>{" "}
        <button type="button" onClick={() => onInspectEdge(null)}>Clear highlight</button>
        {scope === "active" && faceRepair.onRemove && inspectedEdge.incidentFaceCount === 3 &&
          inspectedEdge.incidentFaceOrdinals.length === 3 && <fieldset style={{ marginTop: 6 }}>
            <legend>Incident faces</legend>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              {inspectedEdge.incidentFaceOrdinals.map(ordinal => <button key={ordinal} type="button"
                aria-pressed={ordinal === faceRepair.selectedFaceOrdinal} onClick={() => onInspectEdge(inspectedEdge, ordinal)}>
                f{ordinal}
              </button>)}
              <button type="button" disabled={faceRepair.selectedFaceOrdinal === null}
                onClick={faceRepair.onRemove}>Remove selected face</button>
            </div>
            {faceRepair.selectedFaceOrdinal !== null && <div>Edge incidence after removal: 3 → 2 faces.</div>}
          </fieldset>}
      </div>}
    </details>;
  };

  return <section data-testid="mesh-topology-interpretations" style={{ borderTop: "1px solid #e2e8f0", marginTop: 10, paddingTop: 10, display: "grid", gap: 8, fontSize: 11 }}>
    <strong>Topology interpretations</strong>
    {fastPreview && mesh && <div data-testid="mesh-topology-fast-preview-scope">
      <strong>Fast preview · {previewMethodLabel(fastPreview.algorithm)}</strong>
      <div>{inputFaceCount(mesh).toLocaleString()} preview faces · {inputFaceCount(fastPreview.fullMesh).toLocaleString()} full-mesh faces</div>
      <div>Preview findings apply only to the preview. Sampling or clustering can hide defects and change boundaries or components.</div>
    </div>}
    <div data-testid="mesh-topology-indexed-source">
      <strong>{fastPreview ? "Indexed preview" : "Indexed source"}</strong>
      {indexed ? counts(indexed, indexed.boundaryLoops.length)
        : activeWorkerIndexed ? counts(activeWorkerIndexed, activeWorkerIndexed.boundaryLoopCount)
        : <div>Indexed topology is not yet available. Run a comparison to compute it in the background.</div>}
      {indexed && <div>Euler characteristic {indexed.eulerCharacteristic}</div>}
      {document && <div>{fastPreview ? "Active preview document" : "Document"} {document.identity.id} · revision {document.identity.revision} · resource {document.source.resource.checksum} · structural hash {document.identity.structuralHash}</div>}
      {renderIndexedEdges(activeComparison, mesh, "active")}
      {edit.reportedCrossing && <div>
        <span role="status">Showing reported crossing f{edit.reportedCrossing.firstFace} × f{edit.reportedCrossing.secondFace}
          {edit.reportedCrossing.recordedRevision === null
            ? "." : ` from recorded revision ${edit.reportedCrossing.recordedRevision}. Active Mesh revision ${document?.identity.revision ?? "unavailable"}.`}</span>{" "}
        <button type="button" onClick={edit.reportedCrossing.onClear}>Clear reported crossing</button>
      </div>}
      <MeshVertexSplitPanel controls={edit.vertexSplit} />
      {mesh && <MeshComponentInspectionPanel controls={edit.components} />}
    </div>
    {closedLoops.length > 0 && <details data-testid="mesh-topology-boundary-cap">
      <summary>Cap a boundary loop</summary>
      <p>Choose an indexed loop with 3–{MAX_BOUNDARY_CAP_EDGES} edges to preview its planar cap.</p>
      <ul style={{ maxHeight: 160, overflow: "auto", paddingInlineStart: 20 }}>
        {closedLoops.slice(capPageStart, capPageEnd).map(loop => <li key={loop.label}>
          <button type="button" disabled={loop.edgeCount > MAX_BOUNDARY_CAP_EDGES}
            aria-pressed={boundaryCap.activeLoop === loop} onClick={() => boundaryCap.onPreview?.(loop)}>
            Preview {loop.label} · {loop.edgeCount} edges
          </button>
        </li>)}
      </ul>
      {closedLoops.length > BOUNDARY_LOOP_PAGE_SIZE && <div>
        <button type="button" disabled={capPage === 0} onClick={() => setCapPage(page => page - 1)}>Previous loops</button>{" "}
        {capPageStart + 1}–{capPageEnd} of {closedLoops.length}{" "}
        <button type="button" disabled={capPageEnd >= closedLoops.length} onClick={() => setCapPage(page => page + 1)}>Next loops</button>
      </div>}
      {boundaryCap.activeLoop && <>
        <p role="status">Previewing {boundaryCap.activeLoop.label} with {boundaryCap.triangleCount} cap triangles.</p>
        {capFeedback && <p data-testid="mesh-boundary-cap-crossing-check"
          role={capFeedback.blocked ? "alert" : undefined} aria-live={capFeedback.blocked ? undefined : "polite"}>
          {capFeedback.message}
        </p>}
        <p>Checks crossings through the cap, including its internal diagonals, and coplanar area overlap. Edge-only and point-only contact are allowed.</p>
        <button type="button" disabled={!boundaryCap.onApply} onClick={boundaryCap.onApply}>Apply cap</button>{" "}
        <button type="button" onClick={() => boundaryCap.onPreview?.(null)}>Clear cap preview</button>
      </>}
    </details>}
    <div data-testid="mesh-topology-suitability" style={{ display: "grid", gap: 3 }}>
      <strong>{fastPreview ? "Preview suitability and checks" : "Suitability and separate checks"}</strong>
      <div>Closed-solid suitability: {closedSolidSuitability}</div>
      <div>Triangle validity: {trianglesValid == null ? "unknown" : trianglesValid ? "valid" : "invalid triangles or vertices"}</div>
      <div>Self-intersections: {selfIntersectionStatus}</div>
      <div>An open surface can be valid for surface work; closed-solid suitability is a separate requirement.</div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <label>Spatial-weld tolerance <input data-testid="mesh-topology-comparison-tolerance" type="number" min="0" step="any" value={toleranceText} onChange={(event) => setToleranceText(event.target.value)} style={{ width: 100, marginLeft: 5 }} /></label>
      <button data-testid="mesh-topology-request-comparison" type="button" disabled={!mesh || !document || status === "running"} onClick={() => void requestComparison("active")}>{fastPreview ? "Compare preview interpretations" : "Compare interpretations"}</button>
      {fullMesh && <button data-testid="mesh-topology-request-full-comparison" type="button" disabled={!document || status === "running"} onClick={() => void requestComparison("full")}>Compare full mesh</button>}
      {fullMesh && <button data-testid="mesh-topology-save-full-copy" type="button" disabled={!document || copySave?.status === "saving"} onClick={() => void saveFullMeshCopy(fullMesh)}>Save full mesh copy</button>}
      {edit.undo && <button type="button" onClick={edit.undo.run}>{edit.undo.label}</button>}
      {status === "running" && <button type="button" onClick={cancelComparison}>Cancel comparison</button>}
    </div>
    {currentCopySave && <div data-testid="mesh-topology-full-copy-status" role={currentCopySave.status === "error" ? "alert" : "status"}>{currentCopySave.message}</div>}
    {status !== "idle" && <div role="status">{status === "running" ? "Comparing topology…" : "Comparison cancelled."}</div>}
    {error && <div role="alert">{error}</div>}
    {edit.feedback && <div role={edit.feedback.error ? "alert" : "status"}>{edit.feedback.message}</div>}
    <div data-testid="mesh-topology-spatial-weld">
      <strong>{fastPreview ? "Preview spatial-weld interpretation" : "Spatial-weld interpretation"}</strong>
      {renderSpatialWeld(activeComparison, mesh, "active")}
    </div>
    {fullMesh && <div>
      <div data-testid="mesh-topology-full-indexed-source">
        <strong>Full mesh · Indexed source</strong>
        {results.full ? <>
          {sourceChanged(results.full, fullMesh) && <div>Historical full-mesh counts.</div>}
          {counts(results.full.comparison.indexedSource, results.full.comparison.indexedSource.boundaryLoopCount)}
        </>
          : <div>Not computed. Compare the full mesh to check every source face.</div>}
        {renderIndexedEdges(results.full, fullMesh, "full")}
      </div>
      <div data-testid="mesh-topology-full-spatial-weld">
        <strong>Full mesh · Spatial-weld interpretation</strong>
        {renderSpatialWeld(results.full, fullMesh, "full")}
      </div>
    </div>}
    <div>This comparison reads the source mesh; it does not weld, repair, or change its document.</div>
  </section>;
}
