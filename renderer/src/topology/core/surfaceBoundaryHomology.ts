import { buildCellularBoundaryOperatorsRelativeToEdges } from "./cellularBoundary";
import type { TopologyObject, TopologyResult } from "./contracts";
import { synchronousExactBudgetDiagnostic } from "./exactAnalysisBudget";
import { computeExactHomology, type TopologyHomologyAnalysis } from "./homology";
import { createTopologyResult } from "./provenance";
import type { SurfaceClassificationReport } from "./surfaceClassification";

type CanonicalSource = Pick<TopologyObject, "canonical" | "provenance">;
type SurfaceCertificate = TopologyResult<SurfaceClassificationReport>;
export type BoundaryComponentSelection = "all" | number;
export type BoundaryRelativeHomology = {
  groups: TopologyHomologyAnalysis["integer"]["groups"];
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

export const computeBoundaryRelativeHomology = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
  selection: BoundaryComponentSelection,
): TopologyResult<BoundaryRelativeHomology> => {
  const provenance = {
    sourceRevision: source.provenance.source.revision,
    method: "relative cellular homology over Z with Smith normal form",
    algorithmVersion: "surface-boundary-relative-homology@1",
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
  const homology = computeExactHomology(source, createTopologyResult({
    ...provenance, method: "quotient cellular boundary operators", status: "exact", value: operators,
  }));
  return createTopologyResult({
    ...provenance,
    status: homology.status,
    diagnostics: homology.diagnostics,
    value: homology.value && { groups: homology.value.integer.groups },
    assumptions: ["The subcomplex is the selected certified boundary edges and their endpoint vertices."],
  });
};
