import { expect, test } from "vitest";
import { structuralHash } from "@math3d/core";
import { adaptCurveDefinition } from "../curveAnalysis/infrastructure";
import { curveDocumentFromLegacyDefinition } from "../curveAnalysis/curveDocumentAdapter";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "../curveAnalysis/persistence";
import { curveProfileSource, resolveCurveStudySource } from "./curveProfileSource";
import type { ProfileLink } from "./studyProfile";

const base = { id: "helix3d", label: "Helix", revision: 2, dimension: 3 as const,
  domain: { min: 0, max: 6, parameter: "t", periodic: false, closed: false } };
const helix = adaptCurveDefinition({ ...base, representation: "parametric",
  expressions: { x: "cos(t)", y: "sin(t)", z: "0.2*t" } });
const current = adaptCurveDefinition({ ...base, id: "line", representation: "parametric",
  expressions: { x: "t", y: "0", z: "0" } });
function target(d = helix, native = d, active = current) {
  const link: ProfileLink = { schema: "math3d.study-profile/v1", documentId: "graph", ids: ["series_1"],
    source: "Curves", sourceId: d.identity.curveId, sourceRevision: 2, revisionKey: structuralHash(d.fingerprint),
    hash: structuralHash("series"), initial: 1, locations: [0, .5, 1] };
  const workspace = createCurveAnalysisWorkspaceDocument({ definitions: [d],
    kernelDocuments: [curveDocumentFromLegacyDefinition(native)] });
  return curveProfileSource(link, active, parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(workspace)));
}
test("an inactive preset is restored only if its saved native parameters still match", () => {
  expect(target()).toMatchObject({ kind: "preset", definition: { fingerprint: helix.fingerprint } });
  expect(target(helix, { ...helix, domain: { ...helix.domain, max: 10 } })).toBeNull();
});

test("the active curve cannot substitute the saved revision even when its fingerprint is unchanged", () => {
  expect(target(helix, helix, helix)).toMatchObject({ kind: "active" });
  const revised = { ...helix, identity: { ...helix.identity, curveRevision: 3 } };
  expect(target(helix, helix, revised)).toBeNull();
});

test("a sweep binding fails closed if its exact Curve generation is unavailable", () => {
  const binding = { sourceId: helix.identity.curveId, sourceRevision: helix.identity.curveRevision,
    revisionKey: structuralHash(helix.fingerprint) };
  const workspace = createCurveAnalysisWorkspaceDocument({ definitions: [helix],
    kernelDocuments: [curveDocumentFromLegacyDefinition(helix)] });
  expect(resolveCurveStudySource(binding, current, workspace)).toMatchObject({ kind: "preset" });
  expect(resolveCurveStudySource(binding, current, createCurveAnalysisWorkspaceDocument())).toBeNull();
  const changed = adaptCurveDefinition({ ...base, representation: "parametric",
    expressions: { x: "cos(t)", y: "sin(t)", z: "0.3*t" } });
  expect(changed.identity.curveRevision).toBe(helix.identity.curveRevision);
  expect(resolveCurveStudySource(binding, changed, workspace)).toBeNull();
});
test("a recorded section carries its original samples, parent and revision through reopen", () => {
  const path = adaptCurveDefinition({ ...base, id: "section", representation: "polyline", sourceModule: "mesh",
    points: [[0,0,1], [2,0,1], [2,1,1]], dependencies: [
      { objectId: "block", module: "mesh", revision: "mesh-r1", relation: "cross-section" }] });
  path.source.settings = { curveLength: 3, area: 0, segmentCount: 2, createdAt: 100 };
  expect(target(path)).toMatchObject({ kind: "section", section: { id: "section", sourceModule: "mesh",
    objectName: "block", sourceRevision: "mesh-r1", curveLength: 3, points: [
      { x: 0, y: 0, z: 1 }, { x: 2, y: 0, z: 1 }, { x: 2, y: 1, z: 1 }] } });
});
