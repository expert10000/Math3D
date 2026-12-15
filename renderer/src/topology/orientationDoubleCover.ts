import type { TopologyObject, TopologyResult } from "./core/contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import { findQuotientWalkGap, type BrokenQuotientWalk } from "./core/orderedQuotientWalk";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import type { FundamentalDiagram, FundamentalDiagramBoundaryHalfEdge as HalfEdge, Orientation } from "./types";

type CanonicalSource = Pick<TopologyObject, "canonical" | "provenance">;
type SurfaceCertificate = TopologyResult<SurfaceClassificationReport>;
type LiftedEdge = Pick<FundamentalDiagram["edges"][number], "id" | "from" | "to">;
type CoverUnavailable = { kind: "unavailable"; reason: string };
type CoverPreview = { kind: "ready"; diagram: FundamentalDiagram; edgeLifts: Map<string, readonly [LiftedEdge, LiftedEdge]> } | CoverUnavailable;
type LiftedStep = HalfEdge & { baseEdgeId: string; start: string; end: string };
type OrientationLoopLift = { kind: "lifted"; start: string; end: string; steps: LiftedStep[] } | CoverUnavailable | BrokenQuotientWalk;

export const orientationDoubleCoverUnavailableReason = (source: CanonicalSource, certificate: SurfaceCertificate) => {
  const report = certificate.value;
  if (certificate.status !== "certified-within-model" || certificate.sourceRevision !== source.provenance.source.revision ||
      !report?.eligible || !report.classification || !report.orientability) {
    return "A current connected surface certificate is required.";
  }
  if (report.orientability.orientable) return "This construction is available for certified non-orientable surfaces.";
  const { vertices, edges, faces } = source.canonical;
  const { maxChainDimension, maxAttachmentOccurrences } = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS;
  const occurrences = faces.reduce((sum, face) => sum + face.attachment.length, 0);
  if (2 * Math.max(vertices.length, edges.length, faces.length) > maxChainDimension ||
      2 * occurrences > maxAttachmentOccurrences) {
    return `The cover would exceed the exact limits of ${maxChainDimension} cells per dimension or ${maxAttachmentOccurrences} signed occurrences.`;
  }
  return null;
};

export const previewOrientationDoubleCover = (source: CanonicalSource, certificate: SurfaceCertificate): CoverPreview => {
  const reason = orientationDoubleCoverUnavailableReason(source, certificate);
  if (reason) return { kind: "unavailable", reason };

  const { vertices, edges, faces, name } = source.canonical;
  const edgeIndexById = new Map(edges.map(({ id }, index) => [id, index]));
  // Each edge has two lifts with distinct start and end slots, even for a loop.
  const sourceVertexBySlot = edges.flatMap(({ endpoints }) => [...endpoints, ...endpoints]);
  const parent = sourceVertexBySlot.map((_, slot) => slot);
  const root = (slot: number): number => {
    while (parent[slot] !== slot) {
      parent[slot] = parent[parent[slot]!]!;
      slot = parent[slot]!;
    }
    return slot;
  };

  const firstDirections = new Map<string, Orientation>();
  const liftedFaces: string[] = [];
  for (const face of faces) {
    const occurrences = face.attachment.map(({ edgeId, direction }) => {
      const firstDirection = firstDirections.get(edgeId);
      if (firstDirection === undefined) firstDirections.set(edgeId, direction);
      // The induced directions must cancel across an interior edge. Equal signs exchange sheets.
      return { edgeIndex: edgeIndexById.get(edgeId)!, direction, flipsSheet: firstDirection === direction };
    });
    for (const sheet of [0, 1]) {
      const word = occurrences.map(({ edgeIndex, direction, flipsSheet }) => {
        const lift = 2 * edgeIndex + (flipsSheet ? 1 - sheet : sheet);
        const firstSlot = 2 * lift;
        const start = direction === 1 ? firstSlot : firstSlot + 1;
        const end = direction === 1 ? firstSlot + 1 : firstSlot;
        return { lift, direction, start, end };
      });
      // Consecutive signed occurrences identify the two endpoint slots at a lifted face corner.
      word.forEach(({ end }, index) => {
        const start = word[(index + 1) % word.length]!.start;
        parent[root(end)] = root(start);
      });
      liftedFaces.push(`f${liftedFaces.length}: ${word.map(({ lift, direction }) => `e${lift}${direction === -1 ? "^-1" : ""}`).join(" ")}`);
    }
  }

  const rootsBySourceVertex = new Map(vertices.map(({ id }) => [id, new Set<number>()]));
  sourceVertexBySlot.forEach((vertexId, slot) => rootsBySourceVertex.get(vertexId)!.add(root(slot)));
  const hasTwoVertexLifts = [...rootsBySourceVertex.values()].every((roots) => roots.size === 2);
  const liftsKeepEndpointsDistinct = edges.every((_, index) =>
    root(4 * index) !== root(4 * index + 2) && root(4 * index + 1) !== root(4 * index + 3));
  if (!hasTwoVertexLifts || !liftsKeepEndpointsDistinct) {
    return { kind: "unavailable", reason: "The lifted vertex incidences did not verify as a two-sheet cover." };
  }

  const vertexIdByRoot = new Map<number, string>();
  for (const roots of rootsBySourceVertex.values()) {
    for (const slot of roots) vertexIdByRoot.set(slot, `v${vertexIdByRoot.size}`);
  }
  const liftedEdge = (lift: number): LiftedEdge => ({
    id: `e${lift}`,
    from: vertexIdByRoot.get(root(2 * lift))!,
    to: vertexIdByRoot.get(root(2 * lift + 1))!,
  });
  const edgeLifts = new Map(edges.map(({ id }, index) => [id, [liftedEdge(2 * index), liftedEdge(2 * index + 1)] as const]));
  const liftedEdges = [...edgeLifts.values()].flatMap((pair) => pair.map(({ id, from, to }) => `${id} ${from} ${to}`));
  const diagram = buildFiniteSourceDiagram({
    kind: "cw",
    name: `Orientation double cover of ${name}`,
    vertices: [...vertexIdByRoot.values()].join(" "),
    edges: liftedEdges.join("\n"),
    faces: liftedFaces.join("\n"),
  });
  return { kind: "ready", diagram, edgeLifts };
};

const along = ({ from, to }: LiftedEdge, direction: Orientation): [string, string] =>
  direction === 1 ? [from, to] : [to, from];

export const liftOrientationLoop = (
  source: CanonicalSource,
  certificate: SurfaceCertificate,
  trace: readonly HalfEdge[],
): OrientationLoopLift => {
  const reason = orientationDoubleCoverUnavailableReason(source, certificate);
  if (reason) return { kind: "unavailable", reason };
  if (!trace.length) return { kind: "unavailable", reason: "Trace a closed walk to lift." };
  const maxOccurrences = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS.maxAttachmentOccurrences;
  if (trace.length > maxOccurrences) return { kind: "unavailable", reason: `Trace at most ${maxOccurrences} edge occurrences.` };

  const baseEdges = new Map(source.canonical.edges.map((edge) => [edge.id, edge]));
  const gap = findQuotientWalkGap(baseEdges, trace);
  if (gap) return gap;

  const cover = previewOrientationDoubleCover(source, certificate);
  if (cover.kind === "unavailable") return cover;
  const first = trace[0]!;
  const [firstLift, secondLift] = cover.edgeLifts.get(first.edgeId)!;
  const [start] = along(firstLift, first.direction);
  const [otherLift] = along(secondLift, first.direction);
  let current = start;
  const steps: LiftedStep[] = [];
  for (const { edgeId, direction } of trace) {
    // At a given lifted vertex, exactly one lift of the signed edge starts there.
    const candidates = cover.edgeLifts.get(edgeId)!.filter((edge) => along(edge, direction)[0] === current);
    if (candidates.length !== 1) {
      return { kind: "unavailable", reason: "A unique lifted edge from the current vertex could not be verified." };
    }
    const edge = candidates[0]!;
    const [, end] = along(edge, direction);
    steps.push({ baseEdgeId: edgeId, edgeId: edge.id, direction, start: current, end });
    current = end;
  }
  if (current !== start && current !== otherLift) {
    return { kind: "unavailable", reason: "The lifted endpoint did not verify over the base start vertex." };
  }
  return { kind: "lifted", start, end: current, steps };
};
