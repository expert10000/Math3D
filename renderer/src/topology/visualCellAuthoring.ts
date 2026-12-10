import { cloneFundamentalDiagram } from "./quotientBuilder";
import { nextDiagramId, regenerateBoundaryWordsInPlace } from "./editorTools";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS as limits } from "./core/exactAnalysisBudget";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge } from "./types";

export type CellSelection = { dimension: 0 | 1 | 2; id: string };
export type CellPoint = { x: number; y: number };
export type VisualCellEdit =
  | { kind: "vertex"; point: CellPoint }
  | { kind: "edge"; from: string; to: string }
  | { kind: "triangle"; vertices: string[] }
  | { kind: "face"; attachment: readonly HalfEdge[]; name: string; faceId?: string }
  | { kind: "move"; vertexId: string; point: CellPoint }
  | { kind: "delete"; cell: CellSelection }
  | { kind: "fit" };

export const emptyVisualDiagram = (): FundamentalDiagram => ({ id: "custom/visual-cells", name: "Visual finite complex", vertices: [], edges: [], faces: [],
  edgeOrientations: {}, edgeLabels: {}, edgePairings: {}, vertexLabels: {}, faceBoundaryWords: {},
  metadata: { description: "Visually authored finite incidence source; positions are schematic." } });

/** Old documents may have arbitrary coordinate units. Fit the view without changing incidence. */
export const visualCellLayout = (diagram: FundamentalDiagram) => {
  const fitted = diagram.vertices.some((v) => Math.abs(v.x) > 1.75 || Math.abs(v.y) > 1.3);
  const xs = diagram.vertices.map((v) => v.x), ys = diagram.vertices.map((v) => v.y);
  const minX = xs.length ? Math.min(...xs) : 0, maxX = xs.length ? Math.max(...xs) : 0, minY = ys.length ? Math.min(...ys) : 0, maxY = ys.length ? Math.max(...ys) : 0;
  const cx = fitted ? (minX + maxX) / 2 : 0;
  const cy = fitted ? (minY + maxY) / 2 : 0;
  const scale = fitted ? Math.min(2.8 / Math.max(1, maxX - minX), 2.1 / Math.max(1, maxY - minY)) : 1;
  return { fitted, project: (p: CellPoint): CellPoint => ({ x: (p.x - cx) * scale, y: (p.y - cy) * scale }),
    unproject: (p: CellPoint): CellPoint => ({ x: p.x / scale + cx, y: p.y / scale + cy }) };
};

export type VisualAttachmentGap = {
  kind: "join" | "closure";
  after: number;
  before: number;
  endVertex: string;
  startVertex: string;
};

/** Indices refer to occurrences in the signed word, even when an edge repeats. */
export const inspectVisualAttachment = (diagram: FundamentalDiagram, attachment: readonly HalfEdge[]) => {
  if (attachment.length > limits.maxAttachmentOccurrences) throw new RangeError("At most 4096 attachment occurrences are supported.");
  const edges = new Map(diagram.edges.map((edge) => [edge.id, edge]));
  const invalidOccurrences: number[] = [];
  const occurrences = attachment.map((token, index) => {
    const edge = edges.get(token.edgeId);
    if (!edge || (token.direction !== 1 && token.direction !== -1)) {
      invalidOccurrences.push(index);
      return null;
    }
    return token.direction === 1 ? { start: edge.from, end: edge.to } : { start: edge.to, end: edge.from };
  });
  const gaps: VisualAttachmentGap[] = [];
  const recordGap = (kind: VisualAttachmentGap["kind"], after: number, before: number) => {
    const endVertex = occurrences[after]?.end;
    const startVertex = occurrences[before]?.start;
    if (endVertex !== undefined && startVertex !== undefined && endVertex !== startVertex) {
      gaps.push({ kind, after, before, endVertex, startVertex });
    }
  };
  for (let i = 1; i < occurrences.length; i++) recordGap("join", i - 1, i);
  if (occurrences.length) recordGap("closure", occurrences.length - 1, 0);
  return {
    start: occurrences[0]?.start ?? null,
    end: occurrences.at(-1)?.end ?? null,
    closed: occurrences.length > 0 && gaps.length === 0 && invalidOccurrences.length === 0,
    gaps,
    invalidOccurrences,
  };
};

export const visualAttachmentPath = (diagram: FundamentalDiagram, attachment: readonly HalfEdge[]) => {
  const { start, end, closed, gaps, invalidOccurrences } = inspectVisualAttachment(diagram, attachment);
  if (invalidOccurrences.length) throw new TypeError("Choose an existing edge with direction +1 or -1.");
  const join = gaps.find((gap) => gap.kind === "join");
  if (join) {
    throw new TypeError(`The next occurrence must start at '${join.endVertex}', not '${join.startVertex}'. Reverse its direction or choose another edge.`);
  }
  return { start, end, closed };
};

const checkLimits = (diagram: FundamentalDiagram) => {
  if (Math.max(diagram.vertices.length, diagram.edges.length, diagram.faces.length) > limits.maxChainDimension) throw new RangeError("At most 256 source cells per dimension are supported.");
  if (diagram.faces.reduce((sum, face) => sum + face.boundary.length, 0) > limits.maxAttachmentOccurrences) throw new RangeError("At most 4096 attachment occurrences are supported.");
};

/** Every operation produces one detached source; a rejected operation changes nothing. */
export const applyVisualCellEdit = (diagram: FundamentalDiagram, edit: VisualCellEdit): FundamentalDiagram => {
  const next = cloneFundamentalDiagram(diagram);
  const vertex = (id: string) => { if (!next.vertices.some((v) => v.id === id)) throw new TypeError(`Unknown source vertex '${id}'.`); };
  const addEdge = (from: string, to: string) => {
    vertex(from); vertex(to);
    const id = nextDiagramId("e", next.edges.map((edge) => edge.id));
    next.edges.push({ id, from, to }); next.edgeLabels[id] = ""; next.edgeOrientations[id] = 1; next.edgePairings[id] = [];
    return next.edges[next.edges.length - 1]!;
  };
  const writeFace = (attachment: readonly HalfEdge[], name: string, faceId?: string) => {
    if (!visualAttachmentPath(next, attachment).closed) throw new TypeError("Finish a nonempty closed source-edge walk before attaching a face.");
    const boundary = attachment.map((token) => ({ ...token }));
    if (faceId === undefined) {
      const id = nextDiagramId("f", next.faces.map((face) => face.id));
      next.faces.push({ id, name: name.trim() || id, boundary });
      return;
    }
    const face = next.faces.find((entry) => entry.id === faceId);
    if (!face) throw new TypeError(`Unknown source face '${faceId}'.`);
    face.name = name.trim() || face.id;
    face.boundary = boundary;
  };
  if (edit.kind === "vertex" || edit.kind === "move") {
    if (![edit.point.x, edit.point.y].every(Number.isFinite)) throw new TypeError("Vertex positions must be finite.");
    if (edit.kind === "vertex") {
      const id = nextDiagramId("v", next.vertices.map((v) => v.id)); next.vertices.push({ id, ...edit.point }); next.vertexLabels[id] = id;
    } else { vertex(edit.vertexId); Object.assign(next.vertices.find((v) => v.id === edit.vertexId)!, edit.point); }
  } else if (edit.kind === "edge") addEdge(edit.from, edit.to);
  else if (edit.kind === "face") writeFace(edit.attachment, edit.name, edit.faceId);
  else if (edit.kind === "triangle") {
    if (edit.vertices.length !== 3 || new Set(edit.vertices).size !== 3) throw new TypeError("A triangular face needs three distinct source vertices.");
    edit.vertices.forEach(vertex);
    const key = JSON.stringify([...edit.vertices].sort());
    for (const face of next.faces.filter((f) => f.boundary.length === 3)) {
      const starts = face.boundary.map((token) => { const edge = next.edges.find((e) => e.id === token.edgeId); return token.direction === 1 ? edge?.from : edge?.to; });
      if (new Set(starts).size === 3 && JSON.stringify(starts.sort()) === key) throw new TypeError("That unoriented triangular face already exists. Use a CW attachment to create a distinct 2-cell on the same boundary.");
    }
    const attachment = edit.vertices.map((from, i) => {
      const to = edit.vertices[(i + 1) % 3]!;
      const candidates = next.edges.filter((edge) => edge.from === from && edge.to === to || edge.from === to && edge.to === from);
      if (candidates.length > 1) throw new TypeError("Parallel source edges make this triangle ambiguous. Attach a CW face by choosing its edge occurrences explicitly.");
      const edge = candidates[0] ?? addEdge(from, to);
      return { edgeId: edge.id, direction: (edge.from === from ? 1 : -1) as 1 | -1 };
    });
    writeFace(attachment, "Triangle");
  } else if (edit.kind === "delete") {
    const { dimension, id } = edit.cell;
    if (dimension === 0) {
      vertex(id);
      if (next.edges.some((edge) => edge.from === id || edge.to === id)) throw new TypeError("Remove incident edges before deleting this vertex.");
      next.vertices = next.vertices.filter((v) => v.id !== id); delete next.vertexLabels[id];
    } else if (dimension === 1) {
      if (!next.edges.some((edge) => edge.id === id)) throw new TypeError("Unknown source edge.");
      if (next.faces.some((face) => face.boundary.some((token) => token.edgeId === id))) throw new TypeError("Remove attached faces before deleting this edge.");
      next.edges = next.edges.filter((edge) => edge.id !== id); delete next.edgeLabels[id]; delete next.edgeOrientations[id]; delete next.edgePairings[id];
      for (const key of Object.keys(next.edgePairings)) next.edgePairings[key] = next.edgePairings[key]!.filter((peer) => peer !== id);
    } else {
      if (!next.faces.some((face) => face.id === id)) throw new TypeError("Unknown source face.");
      next.faces = next.faces.filter((face) => face.id !== id); delete next.faceBoundaryWords[id];
    }
  } else if (edit.kind === "fit") {
    const layout = visualCellLayout(next); next.vertices = next.vertices.map((v) => ({ ...v, ...layout.project(v) }));
  }
  if (edit.kind !== "delete" && edit.kind !== "move" && edit.kind !== "fit") checkLimits(next);
  regenerateBoundaryWordsInPlace(next);
  return next;
};
