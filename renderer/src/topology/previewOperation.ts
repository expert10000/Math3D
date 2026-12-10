import { normalizeTopologyDocument, type TopologyDocument } from "@math3d/core";
import { deriveTopologyAlgebraAuthority, type TopologyAlgebraAuthority } from "./algebraPublication";
import { migrateTopologyDocument, type LoadedTopologyDocument } from "./documentFormat";
import { buildQuotientPipeline } from "./quotientBuilder";
import type { FundamentalDiagram, QuotientBuildResult } from "./types";

export const TOPOLOGY_PREVIEW_OPERATION = "topology.diagram-preview";
export type TopologyPreview = { build: QuotientBuildResult; authority: TopologyAlgebraAuthority };
export type TopologyPreviewPayload = { kind: "preview"; document: TopologyDocument } | { kind: "migrate"; value: unknown };
export type TopologyPreviewOutput = { kind: "preview"; preview: TopologyPreview } | { kind: "migrate"; loaded: LoadedTopologyDocument | null };

export const executeTopologyPreview = (payload: TopologyPreviewPayload): TopologyPreviewOutput => {
  if (payload?.kind === "migrate") return { kind: "migrate", loaded: migrateTopologyDocument(payload.value) };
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
  return output?.kind === "preview" && !!output.preview?.build?.topologyObject?.canonical &&
    Array.isArray(output.preview.build.realizations) && ["exact", "unsupported", "failed"].includes(output.preview.authority?.status);
};
