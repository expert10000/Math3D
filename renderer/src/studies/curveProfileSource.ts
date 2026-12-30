import { structuralHash } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { curveDocumentFromLegacyDefinition } from "../curveAnalysis/curveDocumentAdapter";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import type { ProfileLink } from "./studyProfile";

/** Only switch to a saved source if its canonical definition and native document still agree. */
export function resolveCurveStudySource(link: Pick<ProfileLink, "sourceId" | "sourceRevision" | "revisionKey">,
  current: CanonicalCurveDefinition,
  workspace: CurveAnalysisWorkspaceDocument) {
  const id = link.sourceId;
  const matches = (d: CanonicalCurveDefinition) => d.identity.curveId === id &&
    d.identity.curveRevision === link.sourceRevision && structuralHash(d.fingerprint) === link.revisionKey;
  if (current.identity.curveId === id) return matches(current) ? { kind: "active", definition: current } as const : null;
  const row = workspace.scene.entries.find(e => e.id === id);
  if (row) return matches(row.definition) ? { kind: "scene", definition: row.definition } as const : null;
  const definition = workspace.definitions.find(matches);
  const native = workspace.kernelDocuments.find(doc => doc.metadata.legacyCurveId === id);
  if (!definition || !native) return null;
  try {
    if (curveDocumentFromLegacyDefinition(definition).identity.structuralHash !== native.identity.structuralHash)
      return null;
  } catch { return null; }
  if (definition.representation !== "polyline") return { kind: "preset", definition } as const;

  const { points, settings } = definition.source;
  const dependency = definition.dependencies[0];
  if (!points || points.length < 2 || points.some(p => p.length !== 3 || !p.every(Number.isFinite)) ||
      !dependency || (dependency.module === "curves" && dependency.relation !== "rh-discrete-n") ||
      typeof settings?.curveLength !== "number" ||
      typeof settings.area !== "number" || typeof settings.createdAt !== "number" ||
      typeof settings.segmentCount !== "number") return null;
  return { kind: "section", definition, section: {
    id, name: definition.identity.label, objectName: dependency.objectId, closed: definition.domain.closed,
    sourceModule: dependency.module, sourceRevision: dependency.revision, sourceRelation: dependency.relation,
    points: points.map(([x, y, z]) => ({ x, y, z })), area: settings.area, curveLength: settings.curveLength,
    createdAt: settings.createdAt, segmentCount: settings.segmentCount,
  } } as const;
}

export function curveProfileSource(link: ProfileLink | null, current: CanonicalCurveDefinition,
  workspace: CurveAnalysisWorkspaceDocument) {
  return link?.source === "Curves" ? resolveCurveStudySource(link, current, workspace) : null;
}
