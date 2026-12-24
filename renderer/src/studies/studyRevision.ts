import { handoff, meshFingerprint, type Handoff, type SourceBody } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import type { RefinedMesh } from "./flowAnalysis";

export function revisionState(source: Handoff, live: SourceBody | null) {
  if (!live || live.id !== source.id)
    return { state: "missing", reason: "Source is hidden or missing." } as const;
  if (live.portError || (source.route && live.route?.fingerprint !== source.fingerprint)) {
    return {
      state: "route",
      reason: live.portError || "Connection no longer matches the original tube.",
    } as const;
  }
  if (live.revision !== source.revision || meshFingerprint(live.mesh) !== source.fingerprint) {
    return { state: "changed", reason: "The source geometry changed." } as const;
  }
  return { state: "current", reason: "" } as const;
}

// A changed sweep requires the port/station mapping, never a face-index shortcut.
// For a dimensional edit verify both the original index order and welded seams.
export function refreshPatch(
  source: Handoff,
  live: SourceBody,
  output: RefinedMesh,
  face: number,
  ring: boolean,
  probe: number | null,
) {
  const next = handoff(live);
  const a = source.mesh.indices,
    b = next.mesh.indices;
  if (
    source.id !== live.id ||
    source.dataset !== next.dataset ||
    source.route ||
    next.route ||
    live.portError ||
    !a ||
    !b ||
    source.metrics.vertices !== next.metrics.vertices ||
    a.length !== b.length ||
    a.some((i, j) => i !== b[j])
  ) {
    throw Error("Source topology changed or cannot be verified. Select a new patch.");
  }
  const previous = inspectPatch(source.mesh),
    current = inspectPatch(next.mesh);
  if (previous.faces.some((tri, i) => tri.some((v, j) => v !== current.faces[i][j])))
    throw Error("Mesh seams changed. Select a new patch.");
  const refined = refine(current, face, ring);
  if (
    refined.parents.length !== output.parents.length ||
    refined.parents.some((p, i) => p !== output.parents[i]) ||
    (probe !== null && refined.parents[probe] === undefined)
  )
    throw Error("Triangle mapping changed. Select a new patch.");
  return { next, refined };
}
