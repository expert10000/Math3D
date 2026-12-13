import type { FundamentalDiagramBoundaryHalfEdge as HalfEdge, Orientation } from "../types";
import type { CanonicalTopologyFace } from "./contracts";
import { TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS } from "./exactAnalysisBudget";
import { findQuotientWalkGap, isBrokenQuotientWalk, type BrokenQuotientWalk, type QuotientEdgeEndpoints } from "./orderedQuotientWalk";

export const LOOP_CONTRACTION_MAX_OCCURRENCES = 32;
const MAX_STATES = 512;
const MAX_ATTEMPTS = 20_000;

export type LoopContractionInput = {
  edges: QuotientEdgeEndpoints[];
  faces: Pick<CanonicalTopologyFace, "id" | "attachment">[];
  trace: HalfEdge[];
};
type FaceMove = { kind: "face"; at: number; faceId: string; direction: Orientation; start: number; length: number };
type ContractionMove = { kind: "backtrack"; at: number } | FaceMove;
type ContractionStep = ContractionMove & { before: HalfEdge[]; after: HalfEdge[] };
export type LoopContractionResult =
  | BrokenQuotientWalk
  | { kind: "contraction"; steps: ContractionStep[] }
  | { kind: "inconclusive"; searched: number; limited: boolean };

const same = (left: HalfEdge, right: HalfEdge) => left.edgeId === right.edgeId && left.direction === right.direction;
const isBacktrack = (left: HalfEdge, right: HalfEdge) => left.edgeId === right.edgeId && left.direction !== right.direction;
const reverse = (walk: readonly HalfEdge[]): HalfEdge[] =>
  walk.slice().reverse().map(({ edgeId, direction }) => ({ edgeId, direction: direction === 1 ? -1 : 1 }));
const segment = (boundary: readonly HalfEdge[], start: number, length: number): HalfEdge[] =>
  Array.from({ length }, (_, index) => boundary[(start + index) % boundary.length]!);
const replace = (walk: readonly HalfEdge[], at: number, length: number, path: readonly HalfEdge[] = []) =>
  [...walk.slice(0, at), ...path, ...walk.slice(at + length)];
const edgeKey = ({ edgeId, direction }: HalfEdge) => (direction === 1 ? "+" : "-") + edgeId;

/** Reconstruct every move from the source incidence and verify reduction to the constant walk. */
export const replayLoopContraction = ({ edges, faces, trace }: LoopContractionInput, moves: readonly ContractionMove[]): ContractionStep[] => {
  const edgesById = new Map(edges.map((edge) => [edge.id, edge]));
  const facesById = new Map(faces.map((face) => [face.id, face]));
  if (findQuotientWalkGap(edgesById, trace)) throw new Error("Contraction requires a closed quotient walk.");
  let walk = trace;
  const steps = moves.map((move) => {
    const before = walk;
    const { at } = move;
    if (!Number.isInteger(at) || at < 0 || at >= before.length) throw new Error("Invalid contraction occurrence.");
    if (move.kind === "backtrack") {
      if (!before[at + 1] || !isBacktrack(before[at]!, before[at + 1]!)) throw new Error("The traversals do not form a backtrack.");
      walk = replace(before, at, 2);
    } else {
      const face = facesById.get(move.faceId);
      if (!face || findQuotientWalkGap(edgesById, face.attachment)) throw new Error("The contraction references an invalid face boundary.");
      const { direction, start, length } = move;
      const size = face.attachment.length;
      if ((direction !== 1 && direction !== -1) || !Number.isInteger(start) || start < 0 || start >= size ||
          !Number.isInteger(length) || length <= size / 2 || length > size || at + length > before.length) {
        throw new Error("Invalid length-decreasing face move.");
      }
      const boundary = direction === 1 ? face.attachment : reverse(face.attachment);
      if (!segment(boundary, start, length).every((entry, index) => same(entry, before[at + index]!))) {
        throw new Error("The face segment does not match the signed trace.");
      }
      walk = replace(before, at, length, reverse(segment(boundary, start + length, size - length)));
    }
    if (findQuotientWalkGap(edgesById, walk)) throw new Error("A contraction move broke the closed walk.");
    return { ...move, before, after: walk };
  });
  if (walk.length) throw new Error("The moves do not contract the trace to the empty walk.");
  return steps;
};

type FaceStart = Pick<FaceMove, "faceId" | "direction" | "start"> & { boundary: HalfEdge[] };
type SearchNode = { walk: HalfEdge[]; link?: { previous: SearchNode; move: ContractionMove } };

const indexFaceStarts = (faces: LoopContractionInput["faces"], maxLength: number) => {
  const index = new Map<string, FaceStart[]>();
  for (const { id, attachment } of faces) {
    if (attachment.length >= maxLength * 2) continue;
    for (const direction of [1, -1] as const) {
      const boundary = direction === 1 ? attachment : reverse(attachment);
      boundary.forEach((entry, start) => {
        const key = edgeKey(entry);
        const candidate = { faceId: id, direction, start, boundary };
        const starts = index.get(key);
        if (starts) starts.push(candidate); else index.set(key, [candidate]);
      });
    }
  }
  return index;
};

export const findLoopContraction = (input: LoopContractionInput): LoopContractionResult => {
  const { edges, faces, trace } = input;
  const { maxChainDimension, maxAttachmentOccurrences } = TOPOLOGY_SYNCHRONOUS_EXACT_LIMITS;
  if (trace.length < 1 || trace.length > LOOP_CONTRACTION_MAX_OCCURRENCES) {
    throw new RangeError(`Trace between 1 and ${LOOP_CONTRACTION_MAX_OCCURRENCES} edge occurrences.`);
  }
  if (Math.max(edges.length, faces.length) > maxChainDimension ||
      faces.reduce((count, face) => count + face.attachment.length, 0) > maxAttachmentOccurrences) {
    throw new RangeError("The canonical complex exceeds the exact analysis limit.");
  }
  const gap = findQuotientWalkGap(new Map(edges.map((edge) => [edge.id, edge])), trace);
  if (gap) return gap;

  const startsByEdge = indexFaceStarts(faces, trace.length);
  const queue: SearchNode[] = [{ walk: trace }];
  const visited = new Set([JSON.stringify(trace.map(edgeKey))]);
  let limited = false, attempts = 0, searched = 0;
  const offer = (walk: HalfEdge[], previous: SearchNode, move: ContractionMove): LoopContractionResult | undefined => {
    if (!walk.length) {
      const moves = [move];
      for (let node = previous; node.link; node = node.link.previous) moves.push(node.link.move);
      return { kind: "contraction", steps: replayLoopContraction(input, moves.reverse()) };
    }
    const key = JSON.stringify(walk.map(edgeKey));
    if (visited.has(key)) return;
    if (visited.size >= MAX_STATES) { limited = true; return; }
    visited.add(key);
    queue.push({ walk, link: { previous, move } });
  };

  for (const node of queue) {
    searched += 1;
    const { walk } = node;
    for (const [at, entry] of walk.entries()) {
      if (walk[at + 1] && isBacktrack(entry, walk[at + 1]!)) {
        const done = offer(replace(walk, at, 2), node, { kind: "backtrack", at });
        if (done) return done;
      }
      for (const { faceId, direction, start, boundary } of startsByEdge.get(edgeKey(entry)) ?? []) {
        if (++attempts > MAX_ATTEMPTS) return { kind: "inconclusive", searched, limited: true };
        const size = boundary.length;
        const minimum = Math.floor(size / 2) + 1;
        const limit = Math.min(size, walk.length - at);
        if (limit < minimum) continue;
        let matched = 1;
        while (matched < limit && same(boundary[(start + matched) % size]!, walk[at + matched]!)) matched += 1;
        for (let length = matched; length >= minimum; length -= 1) {
          if (++attempts > MAX_ATTEMPTS) return { kind: "inconclusive", searched, limited: true };
          const shorter = reverse(segment(boundary, start + length, size - length));
          const done = offer(replace(walk, at, length, shorter), node, { kind: "face", at, faceId, direction, start, length });
          if (done) return done;
        }
      }
    }
  }
  return { kind: "inconclusive", searched, limited };
};

const isSignedWalk = (value: unknown) => Array.isArray(value) && value.every((entry) =>
  typeof entry?.edgeId === "string" && (entry.direction === 1 || entry.direction === -1));

export const isLoopContractionResult = (value: unknown): value is LoopContractionResult => {
  const result = value as LoopContractionResult | undefined;
  switch (result?.kind) {
    case "broken-walk": return isBrokenQuotientWalk(result);
    case "inconclusive": return Number.isInteger(result.searched) && typeof result.limited === "boolean";
    case "contraction": return Array.isArray(result.steps) && result.steps.every((step) =>
      Number.isInteger(step?.at) && isSignedWalk(step.before) && isSignedWalk(step.after) &&
      (step.kind === "backtrack" || (step.kind === "face" && typeof step.faceId === "string")));
    default: return false;
  }
};
