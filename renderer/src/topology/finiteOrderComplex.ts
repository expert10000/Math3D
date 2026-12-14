import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { formatFiniteSubset, type FiniteTopologyValidation } from "./finiteTopology";

type PointClass = { id: string; points: number };
type EditableOrderComplex = {
  kind: "ready";
  classes: PointClass[];
  edges: string[][];
  triangles: string[][];
};
type OrderComplexPreview = EditableOrderComplex
  | { kind: "invalid" }
  | { kind: "higher-dimensional"; dimension: number; longestChain: PointClass[] };

export const previewFiniteOrderComplex = (validation: FiniteTopologyValidation): OrderComplexPreview => {
  if (!validation.valid || !validation.minimalNeighborhoods) return { kind: "invalid" };
  const { groups } = validation.minimalNeighborhoods;
  const classes = groups.map(({ points }, index) => ({ id: `p${index}`, points }));
  // In the specialization order [x] ≤ [y] iff y is in x's smallest open neighborhood.
  const successors = groups.map(({ neighborhood }, index) => classes.filter(({ points }, next) =>
    index !== next && (neighborhood & points) === points));
  const indexById = new Map(classes.map(({ id }, index) => [id, index]));
  const edges: string[][] = [];
  const triangles: string[][] = [];
  let longestChain: PointClass[] = [];

  const extend = (chain: PointClass[]) => {
    if (chain.length > longestChain.length) longestChain = chain;
    if (chain.length === 2) edges.push(chain.map(({ id }) => id));
    if (chain.length === 3) triangles.push(chain.map(({ id }) => id));
    const last = chain[chain.length - 1]!;
    for (const next of successors[indexById.get(last.id)!]!) extend([...chain, next]);
  };
  for (const point of classes) extend([point]);

  if (longestChain.length > 3) return { kind: "higher-dimensional", dimension: longestChain.length - 1, longestChain };
  return { kind: "ready", classes, edges, triangles };
};

/** Reuse the simplicial authoring path so closure, signs, and exact limits are checked. */
export const buildFiniteOrderComplexDiagram = (elements: readonly string[], preview: EditableOrderComplex) => {
  const diagram = buildFiniteSourceDiagram({
    kind: "simplicial",
    name: "Order complex of the T₀ quotient",
    vertices: preview.classes.map(({ id }) => id).join(" "),
    edges: preview.edges.map((edge) => edge.join(" ")).join("\n"),
    faces: preview.triangles.map((triangle) => triangle.join(" ")).join("\n"),
  });
  return {
    ...diagram,
    vertexLabels: Object.fromEntries(preview.classes.map(({ id, points }) => [id, formatFiniteSubset(elements, points)])),
    metadata: { description: "Simplices are strict chains of indistinguishability classes in the specialization order." },
  };
};
