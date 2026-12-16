import { normalizeTopologyDocument, type TopologyDocument } from "@math3d/core";
import { deriveTopologyAlgebraAuthority, type TopologyAlgebraAuthority } from "./algebraPublication";
import {
  checkBoundaryRelativeOneChain, computeBoundaryRelativeHomology,
  type BoundaryComponentSelection, type BoundaryRelativeHomology, type BoundaryRelativeOneChain,
} from "./core/surfaceBoundaryHomology";
import type { TopologyObject, TopologyResult } from "./core/contracts";
import { findLoopContraction, isLoopContractionResult, type LoopContractionInput, type LoopContractionResult } from "./core/loopContraction";
import { findLoopWitness, isLoopWitnessResult, type LoopWitnessInput, type LoopWitnessResult } from "./core/loopWitness";
import { computeSimplicialCupProducts, isCupProductResult, type CupProductInput, type CupProductResult } from "./core/simplicialCupProducts";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { migrateTopologyDocument, type LoadedTopologyDocument } from "./documentFormat";
import { computeCoverH1Projection, isCoverH1ProjectionResult, type CoverH1ProjectionResult } from "./coverH1Projection";
import { buildQuotientPipeline } from "./quotientBuilder";
import type { FundamentalDiagram, QuotientBuildResult } from "./types";

export const TOPOLOGY_PREVIEW_OPERATION = "topology.diagram-preview";
export type TopologyPreview = { build: QuotientBuildResult; authority: TopologyAlgebraAuthority };
type BoundaryRelativePayload = {
  source: Pick<TopologyObject, "canonical" | "provenance">;
  certificate: TopologyResult<SurfaceClassificationReport>;
  selection: BoundaryComponentSelection;
};
export type TopologyPreviewPayload =
  | { kind: "preview"; document: TopologyDocument }
  | { kind: "migrate"; value: unknown }
  | ({ kind: "relative-boundary" } & BoundaryRelativePayload)
  | ({ kind: "relative-trace"; terms: BoundaryRelativeOneChain["terms"] } & BoundaryRelativePayload)
  | { kind: "loop-witness"; input: LoopWitnessInput }
  | { kind: "loop-contraction"; input: LoopContractionInput }
  | { kind: "cup-products"; input: CupProductInput }
  | { kind: "cover-h1-projection"; base: TopologyObject["canonical"]; edges: string[] };
export type TopologyPreviewOutput =
  | { kind: "preview"; preview: TopologyPreview }
  | { kind: "migrate"; loaded: LoadedTopologyDocument | null }
  | { kind: "relative-boundary"; result: TopologyResult<BoundaryRelativeHomology> }
  | { kind: "relative-trace"; result: TopologyResult<BoundaryRelativeOneChain> }
  | { kind: "loop-witness"; result: LoopWitnessResult }
  | { kind: "loop-contraction"; result: LoopContractionResult }
  | { kind: "cup-products"; result: CupProductResult }
  | { kind: "cover-h1-projection"; result: CoverH1ProjectionResult };

export const executeTopologyPreview = (payload: TopologyPreviewPayload): TopologyPreviewOutput => {
  if (payload?.kind === "migrate") return { kind: "migrate", loaded: migrateTopologyDocument(payload.value) };
  if (payload?.kind === "loop-witness") return { kind: "loop-witness", result: findLoopWitness(payload.input) };
  if (payload?.kind === "loop-contraction") return { kind: "loop-contraction", result: findLoopContraction(payload.input) };
  if (payload?.kind === "cover-h1-projection") return { kind: "cover-h1-projection", result: computeCoverH1Projection(payload.base, payload.edges) };
  if (payload?.kind === "cup-products") return { kind: "cup-products", result: computeSimplicialCupProducts(payload.input) };
  if (payload?.kind === "relative-boundary") {
    return { kind: "relative-boundary", result: computeBoundaryRelativeHomology(payload.source, payload.certificate, payload.selection) };
  }
  if (payload?.kind === "relative-trace") {
    const { source, certificate, selection, terms } = payload;
    return { kind: "relative-trace", result: checkBoundaryRelativeOneChain(source, certificate, selection, terms) };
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
  if (output?.kind === "loop-witness") return isLoopWitnessResult(output.result);
  if (output?.kind === "loop-contraction") return isLoopContractionResult(output.result);
  if (output?.kind === "cover-h1-projection") return isCoverH1ProjectionResult(output.result);
  if (output?.kind === "cup-products") return isCupProductResult(output.result);
  if (output?.kind === "relative-boundary") {
    if (output.result?.status === "exact") return output.result.value?.groups?.length === 3;
    return (output.result?.status === "unsupported" || output.result?.status === "failed") && Array.isArray(output.result.diagnostics);
  }
  if (output?.kind === "relative-trace") {
    const result = output.result;
    if (result?.status !== "exact") {
      return (result?.status === "unsupported" || result?.status === "failed") && Array.isArray(result.diagnostics);
    }
    const evidence = result.value?.evidence;
    return Array.isArray(result.value?.terms) &&
      ((evidence?.kind === "not-cycle" && Array.isArray(evidence.boundary)) ||
       (evidence?.kind === "finite-order" && typeof evidence.order === "string" && Array.isArray(evidence.filling)) ||
       (evidence?.kind === "infinite-order" && typeof evidence.evaluation === "string" && Array.isArray(evidence.cocycle)));
  }
  return output?.kind === "preview" && !!output.preview?.build?.topologyObject?.canonical &&
    Array.isArray(output.preview.build.realizations) && ["exact", "unsupported", "failed"].includes(output.preview.authority?.status);
};
