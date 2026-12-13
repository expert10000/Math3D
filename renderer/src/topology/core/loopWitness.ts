import type { FundamentalDiagramBoundaryHalfEdge } from "../types";
import type { CanonicalTopologyEdge } from "./contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./exactAnalysisBudget";
import type { FundamentalGroupLetter, FundamentalGroupPresentation, FundamentalGroupRelator } from "./fundamentalGroup";

export const LOOP_WITNESS_MAX_GENERATORS = 4;
type Permutation = readonly [number, number, number];

export type LoopWitnessInput = {
  edges: Pick<CanonicalTopologyEdge, "id" | "endpoints">[];
  trace: FundamentalDiagramBoundaryHalfEdge[];
  presentation: Pick<FundamentalGroupPresentation, "generators" | "spanningTreeEdgeIds"> & {
    relators: Pick<FundamentalGroupRelator, "canonicalFaceId" | "freelyReduced">[];
  };
};

export type LoopWitnessResult =
  | { kind: "broken-walk"; after: number; before: number; end: string; start: string; closing: boolean }
  | { kind: "inconclusive"; word: string; assignments: number }
  | {
    kind: "witness";
    word: string;
    loopImage: Permutation;
    generatorImages: { symbol: string; edgeId: string; image: Permutation }[];
    verifiedFaces: string[];
  };

// Each permutation lists the images of 1, 2 and 3. Product means composition from right to left.
const permutations: readonly Permutation[] = [
  [1, 2, 3], [2, 1, 3], [1, 3, 2], [3, 2, 1], [2, 3, 1], [3, 1, 2],
];
const identity = 0;
const products = permutations.map((left) => permutations.map((right) =>
  permutations.findIndex((product) => product.every((entry, point) => entry === left[right[point]! - 1])),
));
const inverses = products.map((row) => row.indexOf(identity));

const isPermutation = (value: unknown): value is Permutation =>
  Array.isArray(value) && value.length === 3 && permutations.some((permutation) => permutation.every((entry, point) => entry === value[point]));

export const isLoopWitnessResult = (value: unknown): value is LoopWitnessResult => {
  const result = value as LoopWitnessResult | undefined;
  switch (result?.kind) {
    case "broken-walk":
      return Number.isInteger(result.after) && Number.isInteger(result.before) &&
        typeof result.end === "string" && typeof result.start === "string" && typeof result.closing === "boolean";
    case "inconclusive":
      return typeof result.word === "string" && Number.isInteger(result.assignments);
    case "witness":
      return typeof result.word === "string" && isPermutation(result.loopImage) &&
        Array.isArray(result.generatorImages) && result.generatorImages.every((generator) =>
          typeof generator?.symbol === "string" && typeof generator.edgeId === "string" && isPermutation(generator.image)) &&
        Array.isArray(result.verifiedFaces) && result.verifiedFaces.every((face) => typeof face === "string");
    default:
      return false;
  }
};

export const formatLoopWitnessPermutation = (permutation: Permutation): string => {
  const seen = new Set<number>();
  const cycles: string[] = [];
  for (const point of [1, 2, 3]) {
    if (seen.has(point) || permutation[point - 1] === point) continue;
    const cycle = [point];
    seen.add(point);
    for (let next = permutation[point - 1]!; next !== point; next = permutation[next - 1]!) {
      cycle.push(next);
      seen.add(next);
    }
    cycles.push(`(${cycle.join(" ")})`);
  }
  return cycles.join("") || "identity";
};

/** Search exact homomorphisms from the current checked CW presentation to S₃. */
export const findLoopWitness = ({ edges, trace, presentation }: LoopWitnessInput): LoopWitnessResult => {
  const limit = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences;
  if (trace.length < 1 || trace.length > limit) throw new RangeError(`Trace between 1 and ${limit} edge occurrences.`);
  const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
  const endpoints = trace.map(({ edgeId, direction }, index) => {
    const edge = edgeById.get(edgeId);
    if (!edge || (direction !== 1 && direction !== -1)) throw new TypeError(`Invalid canonical edge at occurrence ${index + 1}.`);
    const [from, to] = edge.endpoints;
    return direction === 1 ? { start: from, end: to } : { start: to, end: from };
  });
  for (const [index, { end }] of endpoints.entries()) {
    const before = (index + 1) % endpoints.length;
    const { start } = endpoints[before]!;
    if (end !== start) return { kind: "broken-walk", after: index + 1, before: before + 1, end, start, closing: before === 0 };
  }

  const { generators, relators, spanningTreeEdgeIds } = presentation;
  if (generators.length > LOOP_WITNESS_MAX_GENERATORS) {
    throw new RangeError(`The S₃ search supports at most ${LOOP_WITNESS_MAX_GENERATORS} presentation generators.`);
  }
  const tree = new Set(spanningTreeEdgeIds);
  const generatorByEdge = new Map(generators.map((generator) => [generator.canonicalEdgeId, generator]));
  const generatorIndices = new Map(generators.map(({ id }, index) => [id, index]));
  const letters = trace.flatMap(({ edgeId, direction }) => {
    if (tree.has(edgeId)) return [];
    const generator = generatorByEdge.get(edgeId);
    if (!generator) throw new TypeError(`Canonical edge '${edgeId}' is missing from the checked presentation.`);
    return [{ generatorId: generator.id, exponent: direction, symbol: generator.symbol }];
  });
  const word = letters.map(({ symbol, exponent }) => exponent === 1 ? symbol : `${symbol}⁻¹`).join(" ") || "1";
  const compile = (entries: readonly FundamentalGroupLetter[]) => entries.map(({ generatorId, exponent }) => {
    const index = generatorIndices.get(generatorId);
    if (index === undefined || (exponent !== 1 && exponent !== -1)) throw new TypeError("Invalid generator in the checked presentation.");
    return { index, inverse: exponent === -1 };
  });
  const loop = compile(letters);
  const relations = relators.map(({ freelyReduced }) => compile(freelyReduced));
  const evaluate = (entries: ReturnType<typeof compile>, images: number[]) => {
    let value = identity;
    for (const { index, inverse } of entries) {
      const image = images[index]!;
      value = products[value]![inverse ? inverses[image]! : image]!;
    }
    return value;
  };
  const powers = generators.map((_, index) => permutations.length ** index);
  const assignments = permutations.length ** generators.length;
  for (let assignment = 0; assignment < assignments; assignment += 1) {
    const images = powers.map((power) => Math.floor(assignment / power) % permutations.length);
    const loopImage = evaluate(loop, images);
    if (loopImage !== identity && relations.every((relation) => evaluate(relation, images) === identity)) {
      return {
        kind: "witness", word, loopImage: permutations[loopImage]!,
        generatorImages: generators.map(({ symbol, canonicalEdgeId }, index) => ({
          symbol, edgeId: canonicalEdgeId, image: permutations[images[index]!]!,
        })),
        verifiedFaces: relators.map(({ canonicalFaceId }) => canonicalFaceId),
      };
    }
  }
  return { kind: "inconclusive", word, assignments };
};
