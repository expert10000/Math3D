import {
  buildCellularBoundaryOperatorsRelativeToEdges, decodeExactIntegerMatrix, type CellularBoundaryOperators,
} from "./cellularBoundary";
import type { TopologyObject, TopologyResult } from "./contracts";
import { synchronousExactBudgetDiagnostic } from "./exactAnalysisBudget";
import { computeExactHomology, type ExactCellularChain, type TopologyHomologyAnalysis } from "./homology";
import { checkIntegralOneChain, type IntegralOneChainCheck } from "./integralOneChain";
import { createTopologyResult } from "./provenance";
import { smithNormalForm } from "./smithNormalForm";
import type { SurfaceClassificationReport } from "./surfaceClassification";

type CanonicalSource = Pick<TopologyObject, "canonical" | "provenance">;
type SurfaceCertificate = TopologyResult<SurfaceClassificationReport>;
export type BoundaryComponentSelection = "all" | number;
export type BoundaryRelativeHomology = {
  groups: TopologyHomologyAnalysis["integer"]["groups"];
};
export type BoundaryRelativeOneChain = {
  terms: ExactCellularChain["coefficients"];
  evidence: IntegralOneChainCheck;
};

/** Components of the certified boundary graph, in canonical edge order. */
export const getCertifiedBoundaryComponents = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
): string[][] | null => {
  const report = certificate.value;
  if (certificate.status !== "certified-within-model" || certificate.sourceRevision !== source.provenance.source.revision ||
      !report?.eligible || !report.classification) return null;

  const { edges, incidences } = source.canonical;
  const boundary = new Set(report.boundaryEdgeIds);
  const boundaryEdges = new Map(edges.filter(({ id }) => boundary.has(id)).map((edge) => [edge.id, edge]));
  if (boundaryEdges.size !== boundary.size) return null;

  const remaining = new Set(boundaryEdges.keys());
  const components: string[][] = [];
  for (const id of boundaryEdges.keys()) {
    if (!remaining.delete(id)) continue;
    const component = [id];
    for (const member of component) {
      for (const vertex of boundaryEdges.get(member)!.endpoints) {
        for (const neighbor of incidences.vertexToEdges[vertex] ?? []) {
          if (remaining.delete(neighbor)) component.push(neighbor);
        }
      }
    }
    components.push(component);
  }
  return components.length === report.boundaryComponents ? components : null;
};

const buildBoundaryRelativeOperators = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
  selection: BoundaryComponentSelection,
): TopologyResult<CellularBoundaryOperators> => {
  const provenance = {
    sourceRevision: source.provenance.source.revision,
    method: "quotient cellular boundary operators",
    algorithmVersion: "surface-boundary-relative-operators@1",
  };
  const components = getCertifiedBoundaryComponents(source, certificate);
  const selected = selection === "all" ? components?.flat() : components?.[selection];
  if (!selected?.length) {
    return createTopologyResult({
      ...provenance, status: "unsupported",
      diagnostics: [{
        code: "relative-homology/boundary-unavailable", severity: "warning",
        message: "Select one or all components of a certified nonempty surface boundary.",
      }],
    });
  }
  const budgetDiagnostic = synchronousExactBudgetDiagnostic(source);
  if (budgetDiagnostic) return createTopologyResult({ ...provenance, status: "unsupported", diagnostics: [budgetDiagnostic] });

  const operators = buildCellularBoundaryOperatorsRelativeToEdges(source.canonical, new Set(selected));
  if (!operators.chainCondition.holds) {
    return createTopologyResult({
      ...provenance, status: "failed",
      diagnostics: [{
        code: "relative-homology/nonzero-composition", severity: "error",
        message: "The relative boundary operators did not satisfy ∂₁∂₂ = 0.",
      }],
    });
  }
  return createTopologyResult({ ...provenance, status: "exact", value: operators });
};

export const computeBoundaryRelativeHomology = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
  selection: BoundaryComponentSelection,
): TopologyResult<BoundaryRelativeHomology> => {
  const operators = buildBoundaryRelativeOperators(source, certificate, selection);
  const homology = operators.status === "exact" ? computeExactHomology(source, operators) : undefined;
  return createTopologyResult({
    sourceRevision: source.provenance.source.revision,
    method: "relative cellular homology over Z with Smith normal form",
    algorithmVersion: "surface-boundary-relative-homology@1",
    status: homology?.status ?? operators.status,
    diagnostics: homology?.diagnostics ?? operators.diagnostics,
    value: homology?.value && { groups: homology.value.integer.groups },
    assumptions: ["The subcomplex is the selected certified boundary edges and their endpoint vertices."],
  });
};

/** Project the already-signed canonical trace modulo the selected boundary and verify its evidence. */
export const checkBoundaryRelativeOneChain = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
  selection: BoundaryComponentSelection,
  canonicalTerms: readonly ExactCellularChain["coefficients"][number][],
): TopologyResult<BoundaryRelativeOneChain> => {
  const relative = buildBoundaryRelativeOperators(source, certificate, selection);
  const provenance = {
    sourceRevision: relative.sourceRevision,
    method: "exact integral 1-chain check modulo the selected boundary",
    algorithmVersion: "surface-boundary-relative-trace@1",
  };
  if (relative.status !== "exact" || !relative.value) {
    return createTopologyResult({ ...provenance, status: relative.status, diagnostics: relative.diagnostics });
  }
  const operators = relative.value;
  const survivingEdges = new Set(operators.chainCellIds.c1);
  const removedEdges = new Set(source.canonical.edges.filter(({ id }) => !survivingEdges.has(id)).map(({ id }) => id));
  const terms = canonicalTerms.filter(({ cellId }) => !removedEdges.has(cellId));
  const smith = smithNormalForm(decodeExactIntegerMatrix(operators.boundary2), operators.chainCellIds.c2.length);
  const evidence = checkIntegralOneChain(operators, smith, terms);
  return createTopologyResult({ ...provenance, status: "exact", value: { terms, evidence } });
};
