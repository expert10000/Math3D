import { buildFiniteOrderComplexDiagram, previewFiniteOrderComplex } from "./finiteOrderComplex";
import type { FiniteTopologyValidation } from "./finiteTopology";
import { createTopologyObjectFromCWComplex } from "./core/canonicalize";
import { buildExactCellularBoundaryOperators } from "./core/cellularBoundary";
import { computeExactHomology } from "./core/homology";
import { validateCanonicalTopologyObject } from "./core/structuralValidation";

type SignedTriangle = { vertices: readonly string[]; coefficient: string };
type TopDimensionalAction =
  | { kind: "unavailable"; message: string }
  | { kind: "zero" }
  | { kind: "higher-rank"; rank: number }
  | { kind: "multiplier"; multiplier: string; generator: SignedTriangle[]; image: SignedTriangle[] };

export type FiniteSelfMapResult =
  | { kind: "invalid"; message: string }
  | { kind: "discontinuous"; from: number; to: number; imageFrom: number; imageTo: number }
  | { kind: "continuous"; quotient: { points: number; image: number }[]; action: TopDimensionalAction };

const triangleKey = (vertices: readonly string[]) => vertices.join("/");

const computeTopDimensionalAction = (
  elements: readonly string[],
  validation: FiniteTopologyValidation,
  quotient: { points: number; image: number }[],
): TopDimensionalAction => {
  const preview = previewFiniteOrderComplex(validation);
  if (preview.kind !== "ready") {
    return { kind: "unavailable", message: "The order complex must have dimension at most two to compute the induced H₂ map." };
  }

  // Use the same signed triangle attachments as the editable order complex.
  const diagram = buildFiniteOrderComplexDiagram(elements, preview);
  const object = createTopologyObjectFromCWComplex({
    id: diagram.id,
    name: diagram.name,
    vertices: diagram.vertices,
    edges: diagram.edges.map(({ id, from, to }) => ({ id, endpoints: [from, to] })),
    faces: diagram.faces.map(({ id, boundary }) => ({ id, attachment: boundary })),
  });
  const boundary = buildExactCellularBoundaryOperators(object, validateCanonicalTopologyObject(object));
  const result = computeExactHomology(object, boundary);
  const h2 = result.value?.integer.groups[2];
  if (result.status !== "exact" || !h2) {
    return { kind: "unavailable", message: "Exact integral H₂ is unavailable for this order complex." };
  }
  if (h2.bettiNumber === 0) return { kind: "zero" };
  if (h2.bettiNumber > 1) return { kind: "higher-rank", rank: h2.bettiNumber };

  const generatorTerms = new Map(h2.generators[0]?.representative.coefficients.map(({ cellId, coefficient }) => [cellId, BigInt(coefficient)]));
  const generator = object.canonical.faces.map(({ id }) => generatorTerms.get(id) ?? 0n);
  const image = preview.triangles.map(() => 0n);
  const classByMask = new Map(preview.classes.map(({ id, points }) => [points, id]));
  const imageByClass = new Map(quotient.map(({ points, image }) => [classByMask.get(points)!, classByMask.get(image)!]));
  const triangleIndex = new Map(preview.triangles.map((vertices, index) => [triangleKey(vertices), index]));

  for (const [index, triangle] of preview.triangles.entries()) {
    // A nondegenerate image of an increasing chain keeps the increasing orientation.
    const mapped = triangle.map((vertex) => imageByClass.get(vertex)!);
    if (new Set(mapped).size < 3) continue;
    const target = triangleIndex.get(triangleKey(mapped));
    if (target === undefined) {
      return { kind: "unavailable", message: "The induced triangle images could not be verified." };
    }
    image[target] += generator[index]!;
  }

  // With no 3-simplices, H₂ has no 2-boundaries. Verify equality as integer chains.
  const pivot = generator.findIndex((coefficient) => coefficient !== 0n);
  const multiplier = pivot >= 0 ? image[pivot]! / generator[pivot]! : 0n;
  if (pivot < 0 || !image.every((coefficient, index) => coefficient === multiplier * generator[index]!)) {
    return { kind: "unavailable", message: "The induced integral multiplier could not be verified." };
  }
  const terms = (coefficients: readonly bigint[]): SignedTriangle[] => coefficients.flatMap((coefficient, index) =>
    coefficient === 0n ? [] : [{ vertices: preview.triangles[index]!, coefficient: coefficient.toString() }]);
  return { kind: "multiplier", multiplier: multiplier.toString(), generator: terms(generator), image: terms(image) };
};

/** Continuity on a finite space is monotonicity for its specialization preorder. */
export const analyzeFiniteSelfMap = (
  elements: readonly string[],
  validation: FiniteTopologyValidation,
  images: readonly number[],
): FiniteSelfMapResult => {
  const neighborhoods = validation.minimalNeighborhoods;
  if (!validation.valid || !neighborhoods) return { kind: "invalid", message: "A valid finite topology is required." };
  const points = elements.map((_, index) => index);
  if (images.length !== points.length || points.some((point) => {
    const image = images[point];
    return typeof image !== "number" || !Number.isInteger(image) || image < 0 || image >= points.length;
  })) {
    return { kind: "invalid", message: "Choose one image in the universe for every point." };
  }

  const { groups } = neighborhoods;
  const classAtPoint = points.map((point) => groups.findIndex(({ points }) => (points & (1 << point)) !== 0));
  const below = (from: number, to: number) => (groups[classAtPoint[from]!]!.neighborhood & (1 << to)) !== 0;
  for (const from of points) {
    for (const to of points) {
      const imageFrom = images[from]!, imageTo = images[to]!;
      if (below(from, to) && !below(imageFrom, imageTo)) {
        return { kind: "discontinuous", from, to, imageFrom, imageTo };
      }
    }
  }

  // Both comparisons hold for indistinguishable points, so their images share a class.
  const quotient = groups.map(({ points }, index) => {
    const representative = classAtPoint.indexOf(index);
    const target = classAtPoint[images[representative]!]!;
    return { points, image: groups[target]!.points };
  });
  return { kind: "continuous", quotient, action: computeTopDimensionalAction(elements, validation, quotient) };
};
