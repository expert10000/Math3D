import { previewCocycleDoubleCover, type CocycleDoubleCoverPreview } from "./cocycleDoubleCover";
import { createTopologyObjectFromCWComplex } from "./core/canonicalize";
import { buildExactCellularBoundaryOperators } from "./core/cellularBoundary";
import type { CanonicalTopologyComplex, TopologyObject } from "./core/contracts";
import { computeExactHomology, type ExactCellularChain } from "./core/homology";
import { decomposeIntegralOneCycle } from "./core/integralOneChain";
import { validateCanonicalTopologyObject } from "./core/structuralValidation";

type Terms = ExactCellularChain["coefficients"];
type Coordinate = { generatorId: string; coefficient: string; order?: string };
type ProjectionImage = { generatorId: string; lifted: Terms; projected: Terms; coordinates: Coordinate[] };
export type CoverH1ProjectionResult =
  | { kind: "exact"; coverGroup: string; baseGroup: string; verifiedFaces: number; images: ProjectionImage[] }
  | { kind: "unavailable"; message: string };

type ReadyCover = Extract<CocycleDoubleCoverPreview, { kind: "ready" }>;

export const verifiesCoverChainMap = (base: CanonicalTopologyComplex, { diagram, projection }: ReadyCover) => {
  const edges = new Map(base.edges.map((edge) => [edge.id, edge]));
  const faces = new Map(base.faces.map((face) => [face.id, face]));
  return diagram.edges.every(({ id, from, to }) => {
    const endpoints = edges.get(projection.edges[id]!)?.endpoints;
    return !!endpoints && endpoints[0] === projection.vertices[from] && endpoints[1] === projection.vertices[to];
  }) && diagram.faces.every(({ id, boundary }) => {
    const attachment = faces.get(projection.faces[id]!)?.attachment;
    return !!attachment && attachment.length === boundary.length && boundary.every(({ edgeId, direction }, index) =>
      attachment[index]?.edgeId === projection.edges[edgeId] && attachment[index]?.direction === direction);
  });
};

const exactHomology = (object: TopologyObject) => {
  const boundary = buildExactCellularBoundaryOperators(object, validateCanonicalTopologyObject(object));
  const homology = computeExactHomology(object, boundary);
  return boundary.status === "exact" && boundary.value && homology.status === "exact" && homology.value
    ? { boundary: boundary.value, integral: homology.value.integer }
    : null;
};

export const computeCoverH1Projection = (base: CanonicalTopologyComplex, edges: string[]): CoverH1ProjectionResult => {
  const cover = previewCocycleDoubleCover(base, edges);
  if (cover.kind === "unavailable") return { kind: "unavailable", message: cover.reason };
  if (cover.kind === "odd-face") {
    return { kind: "unavailable", message: `Face ${cover.faceId} has odd evaluation.` };
  }
  if (!verifiesCoverChainMap(base, cover)) {
    return { kind: "unavailable", message: "The projection did not preserve the signed edge and face boundaries." };
  }

  // Identity CW analysis retains the same ordered cell bases without building realization geometry.
  const baseExact = exactHomology(createTopologyObjectFromCWComplex(base));
  const { diagram, projection } = cover;
  const coverExact = exactHomology(createTopologyObjectFromCWComplex({
    id: diagram.id, name: diagram.name, vertices: diagram.vertices,
    edges: diagram.edges.map(({ id, from, to }) => ({ id, endpoints: [from, to] })),
    faces: diagram.faces.map(({ id, boundary }) => ({ id, attachment: boundary })),
  }));
  if (!baseExact || !coverExact) {
    return { kind: "unavailable", message: "Exact integral homology is unavailable for the current base or cover." };
  }

  const images: ProjectionImage[] = [];
  for (const { id, representative } of coverExact.integral.groups[1].generators) {
    const totals = new Map<string, bigint>();
    for (const { cellId, coefficient } of representative.coefficients) {
      const baseId = projection.edges[cellId];
      if (baseId === undefined) throw new Error("A lift generator references an unknown projected edge.");
      totals.set(baseId, (totals.get(baseId) ?? 0n) + BigInt(coefficient));
    }
    const projected = base.edges.flatMap(({ id }) => {
      const coefficient = totals.get(id) ?? 0n;
      return coefficient === 0n ? [] : [{ cellId: id, coefficient: coefficient.toString() }];
    });
    const expression = decomposeIntegralOneCycle(baseExact.boundary, baseExact.integral, projected);
    if (!expression) return { kind: "unavailable", message: "A projected generator failed the exact cycle check." };
    images.push({
      generatorId: id, lifted: representative.coefficients, projected,
      coordinates: expression.coordinates.flatMap(({ generator, coefficient }) => coefficient === "0" ? [] : [
        { generatorId: generator.id, coefficient, ...(generator.order === undefined ? {} : { order: generator.order }) },
      ]),
    });
  }
  return {
    kind: "exact", coverGroup: coverExact.integral.groups[1].notation, baseGroup: baseExact.integral.groups[1].notation,
    verifiedFaces: diagram.faces.length, images,
  };
};

export const isCoverH1ProjectionResult = (value: unknown): value is CoverH1ProjectionResult => {
  const result = value as CoverH1ProjectionResult | undefined;
  if (result?.kind === "unavailable") return typeof result.message === "string";
  const terms = (input: unknown) => Array.isArray(input) &&
    input.every((term) => typeof term?.cellId === "string" && typeof term.coefficient === "string");
  return result?.kind === "exact" && typeof result.coverGroup === "string" && typeof result.baseGroup === "string" &&
    Number.isInteger(result.verifiedFaces) && Array.isArray(result.images) &&
    result.images.every((image) => typeof image?.generatorId === "string" && terms(image.lifted) && terms(image.projected) &&
      Array.isArray(image.coordinates) && image.coordinates.every((term: Coordinate) =>
        typeof term?.generatorId === "string" && typeof term.coefficient === "string" &&
        (term.order === undefined || typeof term.order === "string")));
};
