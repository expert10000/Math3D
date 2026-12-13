import type { CanonicalTopologyEdge, CanonicalTopologyFace, CanonicalTopologyVertex } from "./contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./exactAnalysisBudget";
import { reduceMod2, type Mod2HomologyGroup } from "./homology";
import { findQuotientWalkGap } from "./orderedQuotientWalk";

export const MAX_CUP_PRODUCT_BASIS_SIZE = 8;
export type CupProductInput = {
  complex: {
    vertices: Pick<CanonicalTopologyVertex, "id">[];
    edges: Pick<CanonicalTopologyEdge, "id" | "endpoints">[];
    faces: Pick<CanonicalTopologyFace, "id" | "attachment">[];
  };
  h1: Mod2HomologyGroup;
  h2: Mod2HomologyGroup;
};

type CupBasisTerm = { cycleId: string; cellIds: string[] };
type CupProductTable = {
  degreeOne: CupBasisTerm[];
  degreeTwo: CupBasisTerm[];
  coordinates: number[][][];
};
export type CupProductResult = { kind: "exact"; table: CupProductTable } | { kind: "unsupported"; reason: string };

type OrderedTriangle = { edges: [number, number, number] };
type Eligibility = { triangles: OrderedTriangle[]; edgeBoundaries: number[][] } | { reason: string };
const pairKey = (left: string, right: string) => JSON.stringify([left, right].sort());

/** Qualify the actual quotient incidence as an abstract simplicial complex. */
export const checkCupProductEligibility = ({ complex, h1, h2 }: CupProductInput): Eligibility => {
  const { vertices, edges, faces } = complex;
  if (Math.max(vertices.length, edges.length, faces.length) > TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension) {
    return { reason: "The complex exceeds the exact analysis limit." };
  }
  if (h1.dimension > MAX_CUP_PRODUCT_BASIS_SIZE || h2.dimension > MAX_CUP_PRODUCT_BASIS_SIZE) {
    return { reason: `The table supports up to ${MAX_CUP_PRODUCT_BASIS_SIZE} basis classes in each degree.` };
  }
  const vertexIndices = new Map(vertices.map(({ id }, index) => [id, index]));
  const edgesById = new Map(edges.map((edge) => [edge.id, edge]));
  if (vertexIndices.size !== vertices.length || edgesById.size !== edges.length ||
      new Set(faces.map(({ id }) => id)).size !== faces.length) {
    return { reason: "Simplicial cells must have distinct canonical identifiers." };
  }
  const edgesByPair = new Map<string, number>();
  const edgeBoundaries: number[][] = [];
  for (const [index, { endpoints: [first, second] }] of edges.entries()) {
    if (first === second) return { reason: "A simplicial edge must have two distinct vertices. The quotient contains a loop edge." };
    const key = pairKey(first, second);
    if (edgesByPair.has(key)) return { reason: "The quotient contains parallel edges between the same two vertices." };
    const a = vertexIndices.get(first), b = vertexIndices.get(second);
    if (a === undefined || b === undefined) return { reason: "An edge references an unknown vertex." };
    edgesByPair.set(key, index);
    edgeBoundaries.push([a, b]);
  }
  const triples = new Set<string>();
  const triangles: OrderedTriangle[] = [];
  for (const face of faces) {
    const { attachment } = face;
    if (attachment.length !== 3 || new Set(attachment.map(({ edgeId }) => edgeId)).size !== 3 ||
        attachment.some(({ edgeId, direction }) => !edgesById.has(edgeId) || (direction !== 1 && direction !== -1)) ||
        findQuotientWalkGap(edgesById, attachment)) {
      return { reason: `Face ${face.id} must have a closed boundary of three distinct edges.` };
    }
    const ordered = [...new Set(attachment.flatMap(({ edgeId }) => edgesById.get(edgeId)!.endpoints))].sort();
    if (ordered.length !== 3) return { reason: `Face ${face.id} must have three distinct vertices.` };
    const key = JSON.stringify(ordered);
    if (triples.has(key)) return { reason: "The quotient contains more than one triangle with the same three vertices." };
    triples.add(key);
    const [a, b, c] = ordered as [string, string, string];
    triangles.push({ edges: [edgesByPair.get(pairKey(a, b))!, edgesByPair.get(pairKey(b, c))!, edgesByPair.get(pairKey(a, c))!] });
  }
  return { triangles, edgeBoundaries };
};

const cycleSupports = (group: Mod2HomologyGroup, cellIds: string[], boundaries: readonly (readonly number[])[]) => {
  if (group.dimension !== group.generators.length) throw new Error("The current mod-2 basis has inconsistent dimensions.");
  const byId = new Map(cellIds.map((id, index) => [id, index]));
  return group.generators.map(({ representative }) => {
    if (representative.degree !== group.degree) throw new Error("A mod-2 representative has the wrong degree.");
    const support = new Set<number>();
    const residual = new Set<number>();
    for (const { cellId, coefficient } of representative.coefficients) {
      const index = byId.get(cellId);
      if (index === undefined || coefficient !== "1" || support.has(index)) throw new Error("A mod-2 representative has an invalid cell term.");
      support.add(index);
      for (const term of boundaries[index]!) {
        if (!residual.delete(term)) residual.add(term);
      }
    }
    if (!support.size || residual.size) throw new Error("A mod-2 representative is not a nonempty cycle.");
    return [...support];
  });
};

const rowForSupport = (support: readonly number[], length: number) => {
  const row = Array<number>(length).fill(0);
  for (const index of support) row[index] = 1;
  return row;
};

export const computeSimplicialCupProducts = (input: CupProductInput): CupProductResult => {
  const eligibility = checkCupProductEligibility(input);
  if ("reason" in eligibility) return { kind: "unsupported", reason: eligibility.reason };

  const { h1, h2, complex } = input;
  if (h1.degree !== 1 || h2.degree !== 2) throw new Error("Cup products require the degree-one and degree-two mod-2 homology bases.");
  const { triangles, edgeBoundaries } = eligibility;
  const edgeIds = complex.edges.map(({ id }) => id);
  const faceIds = complex.faces.map(({ id }) => id);
  const faceBoundaries = triangles.map(({ edges }) => edges);
  const oneCycles = cycleSupports(h1, edgeIds, edgeBoundaries);
  const twoCycles = cycleSupports(h2, faceIds, faceBoundaries);
  const edgeCount = edgeIds.length;
  // Each solution is a cocycle vanishing on face boundaries and dual to the published H1 cycles.
  const equations = [
    ...faceBoundaries.map((edges) => rowForSupport(edges, edgeCount + h1.dimension)),
    ...oneCycles.map((cycle, index) => rowForSupport([...cycle, edgeCount + index], edgeCount + h1.dimension)),
  ];
  const reduced = reduceMod2(equations, edgeCount + h1.dimension, edgeCount);
  const cochains = h1.generators.map((_, slot) => {
    const values = Array<number>(edgeCount).fill(0);
    reduced.pivots.forEach((pivot, row) => { values[pivot] = reduced.rows[row]![edgeCount + slot]!; });
    const verified = equations.every((row) =>
      values.reduce((parity, value, index) => parity ^ (value & row[index]!), 0) === row[edgeCount + slot]);
    if (!verified) throw new Error("The cocycle could not be verified against the current homology basis.");
    return values;
  });

  // Alexander–Whitney on each ordered triangle [a,b,c], then evaluate on the published H2 cycles.
  const coordinates = cochains.map((left) => cochains.map((right) => twoCycles.map((cycle) =>
    cycle.reduce((parity, face) => {
      const [ab, bc] = triangles[face]!.edges;
      return parity ^ (left[ab]! & right[bc]!);
    }, 0))));
  return {
    kind: "exact",
    table: {
      degreeOne: h1.generators.map(({ id }, index) => ({
        cycleId: id, cellIds: edgeIds.filter((_, edge) => cochains[index]![edge] === 1),
      })),
      degreeTwo: h2.generators.map(({ id }, index) => ({
        cycleId: id, cellIds: twoCycles[index]!.map((face) => faceIds[face]!),
      })),
      coordinates,
    },
  };
};

export const isCupProductResult = (value: unknown): value is CupProductResult => {
  const result = value as CupProductResult | undefined;
  if (result?.kind === "unsupported") return typeof result.reason === "string";
  if (result?.kind !== "exact") return false;
  const { degreeOne, degreeTwo, coordinates } = result.table ?? {};
  const isBasis = (basis: unknown): basis is CupBasisTerm[] => Array.isArray(basis) &&
    basis.every((term) => typeof term?.cycleId === "string" && Array.isArray(term.cellIds) &&
      term.cellIds.every((id: unknown) => typeof id === "string"));
  return isBasis(degreeOne) && isBasis(degreeTwo) && Array.isArray(coordinates) && coordinates.length === degreeOne.length &&
    coordinates.every((row) => Array.isArray(row) && row.length === degreeOne.length &&
      row.every((vector) => Array.isArray(vector) && vector.length === degreeTwo.length &&
        vector.every((bit) => bit === 0 || bit === 1)));
};
