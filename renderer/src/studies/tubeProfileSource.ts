import { structuralHash } from "@math3d/core";
import { handoff, meshFingerprint, type SourceBody } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import { matchesProfileSource, type ProfileLink } from "./studyProfile";

export const tubePreviewKey = (source: Pick<SourceBody, "id" | "revision"> & { fingerprint: string }, preview: string) =>
  JSON.stringify([source.id, source.revision, source.fingerprint, preview]);

/** Recover the exact saved refinement from a visible, current Geometry tube. */
export function resolveTubeProfile(link: ProfileLink, body: SourceBody | null) {
  const recipe = link.tubeStudy;
  if (!recipe || !body?.route || body.portError || !matchesProfileSource(link, body)) return null;
  try {
    const source = handoff(body);
    if (source.fingerprint !== body.route.fingerprint) return null;
    const output = refine(inspectPatch(source.mesh), recipe.face, recipe.ring);
    const revisionKey = tubePreviewKey(source, meshFingerprint(output.mesh));
    if (structuralHash(revisionKey) !== link.revisionKey) return null;
    return { source, recipe, revisionKey, parents: output.parents };
  } catch { return null; }
}
