import { normalizeTopologyDocument, type TopologyDocument } from "@math3d/core";
import { deriveTopologyAlgebraAuthority, type TopologyAlgebraAuthority } from "./algebraPublication";
import {
  computeBoundaryRelativeHomology, type BoundaryComponentSelection, type BoundaryRelativeHomology,
} from "./core/surfaceBoundaryHomology";
import type { TopologyObject, TopologyResult } from "./core/contracts";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { migrateTopologyDocument, type LoadedTopologyDocument } from "./documentFormat";
import { buildQuotientPipeline } from "./quotientBuilder";
import type { FundamentalDiagram, QuotientBuildResult } from "./types";

export const TOPOLOGY_PREVIEW_OPERATION = "topology.diagram-preview";
export type TopologyPreview = { build: QuotientBuildResult; authority: TopologyAlgebraAuthority };
export type TopologyPreviewPayload =
  | { kind: "preview"; document: TopologyDocument }
  | { kind: "migrate"; value: unknown }
  | {
    kind: "relative-boundary";
    source: Pick<TopologyObject, "canonical" | "provenance">;
    certificate: TopologyResult<SurfaceClassificationReport>;
    selection: BoundaryComponentSelection;
  };
export type TopologyPreviewOutput =
  | { kind: "preview"; preview: TopologyPreview }
  | { kind: "migrate"; loaded: LoadedTopologyDocument | null }
  | { kind: "relative-boundary"; result: TopologyResult<BoundaryRelativeHomology> };

export const executeTopologyPreview = (payload: TopologyPreviewPayload): TopologyPreviewOutput => {
  if (payload?.kind === "migrate") return { kind: "migrate", loaded: migrateTopologyDocument(payload.value) };
  if (payload?.kind === "relative-boundary") {
    return { kind: "relative-boundary", result: computeBoundaryRelativeHomology(payload.source, payload.certificate, payload.selection) };
  }
  if (payload?.kind !== "preview") throw new TypeError("Invalid Topology preview operation.");
  const normalized = normalizeTopologyDocument(payload.document);
  if (!normalized.ok || normalized.value.source.kind !== "fundamental-diagram") throw new TypeError("Preview requires a valid fundamental-diagram document.");
  const document = normalized.value;
  const diagram = document.source.model as unknown as FundamentalDiagram;
  if (!Array.isArray(diagram.vertices) || !Array.isArray(diagram.edges) || !Array.isArray(diagram.faces)) throw new TypeError("Invalid finite diagram.");
  // Admission bounds construction too, before fan refinement/realization allocation.
  // The existing 256-cell exact-algebra ceiling is independently enforced downstream.
  if (Math.max(diagram.vertices.length, diagram.edges.length, diagram.faces.length) > 4096 ||
      diagram.faces.reduce((sum, face) => sum + face.boundary.length, 0) > 16384) throw new RangeError("Diagram preview construction limit exceeded. Use a smaller finite source.");
  return { kind: "preview", preview: { build: buildQuotientPipeline(diagram), authority: deriveTopologyAlgebraAuthority(document) } };
};

export const isTopologyPreviewOutput = (value: unknown): value is TopologyPreviewOutput => {
  const output = value as TopologyPreviewOutput;
  if (output?.kind === "migrate") return output.loaded === null || !!output.loaded?.diagram && !!output.loaded?.buildResult;
  if (output?.kind === "relative-boundary") {
    if (output.result?.status === "exact") return output.result.value?.groups?.length === 3;
    return (output.result?.status === "unsupported" || output.result?.status === "failed") && Array.isArray(output.result.diagnostics);
  }
  return output?.kind === "preview" && !!output.preview?.build?.topologyObject?.canonical &&
    Array.isArray(output.preview.build.realizations) && ["exact", "unsupported", "failed"].includes(output.preview.authority?.status);
};
