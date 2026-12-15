import type { TopologyObject, TopologyResult } from "./core/contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./core/exactAnalysisBudget";
import type { SurfaceClassificationReport } from "./core/surfaceClassification";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import type { FundamentalDiagram, Orientation } from "./types";

type CanonicalSource = Pick<TopologyObject, "canonical" | "provenance">;
type SurfaceCertificate = TopologyResult<SurfaceClassificationReport>;
type CoverPreview = { kind: "ready"; diagram: FundamentalDiagram } | { kind: "unavailable"; reason: string };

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
  const liftedEdges = Array.from({ length: 2 * edges.length }, (_, lift) => {
    const from = vertexIdByRoot.get(root(2 * lift))!;
    const to = vertexIdByRoot.get(root(2 * lift + 1))!;
    return `e${lift} ${from} ${to}`;
  });
  const diagram = buildFiniteSourceDiagram({
    kind: "cw",
    name: `Orientation double cover of ${name}`,
    vertices: [...vertexIdByRoot.values()].join(" "),
    edges: liftedEdges.join("\n"),
    faces: liftedFaces.join("\n"),
  });
  return { kind: "ready", diagram };
};
