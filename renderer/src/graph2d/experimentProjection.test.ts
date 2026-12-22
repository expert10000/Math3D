import { it, expect } from "vitest";
import {
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
  Graph2DPointTableStore,
  createGraph2DSurfacePointEvaluator,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { experiment, examples } from "../kernel/experiment";
import { studyDraft, sourceKey } from "./experimentProjection";
import { matchingProfile, promoteExperiment } from "./experimentLinks";
import { meridianMesh } from "./experimentMesh";
import { profilePair } from "./experimentProfiles";
import { radialIsosurface } from "./radialIsosurface";
it("GC78 links a circle to three modules and retains the profile after JSON replay", () => {
  const a = new Graph2DCommandAdapter(
    createEmptyGraph2DDocument("circle-study"),
  );
  const run = () => experiment(examples.ring, sourceKey(a.document()));
  const initial = run();
  const doc = a.commitScene(
    applyGraph2DAuthoring(a.document(), studyDraft(a.document(), initial)),
    "create-parametric",
  );
  expect(() => studyDraft(doc, initial)).toThrow(/changed/);
  const next = run();
  expect(matchingProfile(doc, next)).toBe(doc.selection.objectId);
  for (const target of ["curve", "geometry", "surface"] as const) {
    const p = promoteExperiment(doc, next, target);
    expect(p.trace.sourceDocumentId).toBe(doc.identity.id);
  }
  const model = promoteExperiment(doc, next, "surface");
  if (
    "parameters" in model.document.source &&
    "definition" in model.document.source &&
    next.data.kind === "ring"
  ) {
    const point = createGraph2DSurfacePointEvaluator(
      model.document as import("@math3d/core").SurfaceDocument,
    )(Math.PI / 2, 0);
    expect(point[0]).toBeCloseTo(3);
    expect(point[1]).toBeCloseTo(1);
    expect(meridianMesh(next.data).positions[3 * 8 + 1]).toBeCloseTo(point[1]);
  } else throw Error("Surface required");
  expect(
    matchingProfile(doc, experiment("M3DRingProfile[4,1,32]", sourceKey(doc))),
  ).toBeUndefined();
  const pair = profilePair(doc, next, new Graph2DPointTableStore());
  const result = a.commitScene(
    applyGraph2DAuthoring(doc, pair),
    "create-point-series-pair",
  );
  expect(result.source.objects.length).toBe(3);
  expect(a.undo()?.source.objects).toEqual(doc.source.objects);
  a.redo();
  expect(
    Graph2DCommandAdapter.restore(
      JSON.parse(JSON.stringify(a.exportReplay())),
    ).document().source,
  ).toEqual(result.source);
});
it("GC78 accepts the real implicit cubic and reversed field, rejects a mismatched result", () => {
  const doc = createEmptyGraph2DDocument("other");
  for (const command of [examples.cubic, "M3DRotationStudy[2,-1,64]"]) {
    const run = experiment(command, sourceKey(doc));
    expect(
      applyGraph2DAuthoring(doc, studyDraft(doc, run)).source.objects,
    ).toHaveLength(1);
    expect(() => studyDraft(doc, { ...run, hash: "stale" })).toThrow();
  }
});
it("GC78 separately promotes a verified sphere with source identity", () => {
  expect(() => radialIsosurface(AbortSignal.abort())).toThrow();
  const result = radialIsosurface();
  expect(result.adapter.mesh().source).toMatchObject({
    kind: "derivedVectorFieldIsosurface",
    topology: { watertight: true },
    source: { documentId: result.workspace.entries[0].expected.id },
  });
});
