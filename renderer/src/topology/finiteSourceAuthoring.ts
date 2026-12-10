import type { FundamentalDiagram, FundamentalDiagramFace, Orientation } from "./types";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";

export type FiniteSourceDraft = { kind: "cw" | "simplicial"; name: string; vertices: string; edges: string; faces: string };
const lines = (text: string) => text.split(/\r?\n/).map((text, index) => ({ text: text.trim(), line: index + 1 })).filter((entry) => entry.text);
const tokens = (text: string) => text.trim().split(/[\s,]+/).filter(Boolean);
const id = (value: string) => {
  if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(value) || Object.hasOwn(Object.prototype, value)) throw new TypeError(`Invalid identifier '${value}'. Use a letter followed by letters, digits or underscores (up to 32 characters).`);
  return value;
};
const unique = (values: string[], context: string) => {
  if (new Set(values).size !== values.length) throw new TypeError(`${context} must have distinct identifiers.`);
};
const max = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxChainDimension;

/** Identity incidence source: labels never identify distinct cells implicitly. */
export const buildFiniteSourceDiagram = (draft: FiniteSourceDraft): FundamentalDiagram => {
  if (draft.kind !== "cw" && draft.kind !== "simplicial") throw new TypeError("Choose a finite CW or simplicial source.");
  const vertexIds = tokens(draft.vertices).map(id);
  unique(vertexIds, "Vertices");
  if (vertexIds.length > max) throw new RangeError(`At most ${max} vertices are supported.`);
  const vertices = new Set(vertexIds);
  const edges: FundamentalDiagram["edges"] = [], faces: FundamentalDiagramFace[] = [];
  const requireVertex = (value: string, context: string) => { if (!vertices.has(value)) throw new TypeError(`${context}: unknown vertex '${value}'. Declare every vertex explicitly.`); };
  if (draft.kind === "cw") {
    for (const entry of lines(draft.edges)) {
      const parts = tokens(entry.text);
      if (parts.length !== 3) throw new TypeError(`Edge line ${entry.line}: use 'edgeId startVertex endVertex'.`);
      const [edgeId, from, to] = parts.map(id) as [string, string, string];
      requireVertex(from, `Edge line ${entry.line}`); requireVertex(to, `Edge line ${entry.line}`);
      edges.push({ id: edgeId, from, to });
    }
    unique(edges.map((edge) => edge.id), "Edges");
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));
    for (const entry of lines(draft.faces)) {
      const match = /^([^:]+):(.*)$/.exec(entry.text);
      if (!match) throw new TypeError(`Face line ${entry.line}: use 'faceId: a b a^-1 b^-1'.`);
      const faceId = id(match[1]!.trim()), word = tokens(match[2]!);
      if (!word.length) throw new TypeError(`Face line ${entry.line}: provide a nonempty closed edge word.`);
      const attachment = word.map((token) => {
        const inverse = token.endsWith("^-1"), edgeId = id(inverse ? token.slice(0, -3) : token);
        if (!edgeById.has(edgeId)) throw new TypeError(`Face line ${entry.line}: unknown edge '${edgeId}'.`);
        return { edgeId, direction: (inverse ? -1 : 1) as Orientation };
      });
      attachment.forEach((current, i) => {
        const next = attachment[(i + 1) % attachment.length]!;
        const edge = edgeById.get(current.edgeId)!, nextEdge = edgeById.get(next.edgeId)!;
        const end = current.direction === 1 ? edge.to : edge.from;
        const start = next.direction === 1 ? nextEdge.from : nextEdge.to;
        if (end !== start) throw new TypeError(`Face '${faceId}' is not a closed walk at occurrence ${i + 1}: '${end}' does not meet '${start}'.`);
      });
      faces.push({ id: faceId, name: faceId, boundary: attachment });
    }
    unique(faces.map((face) => face.id), "Faces");
  } else {
    const edgeByPair = new Map<string, FundamentalDiagram["edges"][number]>();
    const edgeFor = (from: string, to: string) => {
      const [a, b] = [from, to].sort() as [string, string], key = `${a}:${b}`;
      if (!edgeByPair.has(key)) {
        const edge = { id: `e${edges.length}`, from: a, to: b };
        edges.push(edge); edgeByPair.set(key, edge);
      }
      const edge = edgeByPair.get(key)!;
      return { edgeId: edge.id, direction: (edge.from === from ? 1 : -1) as Orientation };
    };
    for (const entry of lines(draft.edges)) {
      const pair = tokens(entry.text);
      if (pair.length !== 2 || new Set(pair).size !== 2) throw new TypeError(`Edge line ${entry.line}: supply two distinct vertex identifiers.`);
      pair.forEach((value) => requireVertex(value, `Edge line ${entry.line}`));
      if (edgeByPair.has([...pair].sort().join(":"))) throw new TypeError(`Edge line ${entry.line}: duplicate unoriented simplex.`);
      edgeFor(pair[0]!, pair[1]!);
    }
    const triangles = new Set<string>();
    for (const entry of lines(draft.faces)) {
      const triangle = tokens(entry.text);
      if (triangle.length !== 3 || new Set(triangle).size !== 3) throw new TypeError(`Triangle line ${entry.line}: supply three distinct vertex identifiers.`);
      triangle.forEach((value) => requireVertex(value, `Triangle line ${entry.line}`));
      const key = [...triangle].sort().join(":");
      if (triangles.has(key)) throw new TypeError(`Triangle line ${entry.line}: duplicate unoriented simplex.`);
      triangles.add(key);
      faces.push({ id: `f${faces.length}`, name: `Triangle ${faces.length + 1}`, boundary: triangle.map((from, i) => edgeFor(from, triangle[(i + 1) % 3]!)) });
    }
  }
  if (edges.length > max || faces.length > max) throw new RangeError(`At most ${max} edges and ${max} faces are supported; triangle edges include automatic closure.`);
  if (faces.reduce((sum, face) => sum + face.boundary.length, 0) > TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences) throw new RangeError("At most 4096 face attachment occurrences are supported.");
  return {
    id: `custom/finite-${draft.kind}`, name: draft.name.trim() || `Finite ${draft.kind === "cw" ? "CW" : "simplicial"} complex`,
    vertices: vertexIds.map((id, i) => ({ id, x: vertexIds.length === 1 ? 250 : 250 + 120 * Math.cos(2 * Math.PI * i / vertexIds.length), y: vertexIds.length === 1 ? 170 : 170 + 120 * Math.sin(2 * Math.PI * i / vertexIds.length) })),
    edges, faces,
    vertexLabels: Object.fromEntries(vertexIds.map((id) => [id, id])),
    edgeLabels: Object.fromEntries(edges.map((edge) => [edge.id, edge.id])),
    edgeOrientations: Object.fromEntries(edges.map((edge) => [edge.id, 1 as const])), edgePairings: {},
    faceBoundaryWords: Object.fromEntries(faces.map((face) => [face.id, face.boundary.map((entry) => `${entry.edgeId}${entry.direction === -1 ? "^-1" : ""}`).join(" ")])),
    metadata: { description: `Authored finite ${draft.kind} incidence source; vertex positions are schematic and distinct cells have no implicit pairings.` },
  };
};
