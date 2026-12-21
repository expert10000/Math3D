import { it, expect } from "vitest";
import {
  applyGraph2DAuthoring,
  createEmptyGraph2DDocument,
  type CanonicalJsonValue,
  type Math3DProject,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { buildGraphRevolutionStudy } from "../projects/graphRevolutionStudy";
import {
  verifyMixedWorkspaceReplay,
  MIXED_REPLAY_FORMATS,
} from "../kernel/mixedWorkspaceReplay";
import { experiment, examples } from "../kernel/experiment";
import { studyDraft, sourceKey } from "./experimentProjection";
import { matchingProfile, revolution } from "./experimentLinks";
it("GUX-24 captures the Y-axis experiment and retains prior surface and mesh generations after a radius edit", () => {
  const a = new Graph2DCommandAdapter(createEmptyGraph2DDocument("journey"));
  const graph = () => a.document();
  const result = (command: string) => experiment(command, sourceKey(graph()));
  const initial = studyDraft(graph(), result(examples.ring));
  a.commitScene(applyGraph2DAuthoring(graph(), initial), "create-parametric");
  const objectId = graph().selection.objectId!;
  function save(previous?: Math3DProject) {
    const replay = a.exportReplay();
    return buildGraphRevolutionStudy({
      graph: graph(),
      objectId,
      options: revolution,
      previous,
      stableKey: "y-axis-study",
      graphEntry: {
        module: "graph2d",
        expected: graph().identity,
        checkpoint: replay.checkpoint.document,
        replay: {
          format: MIXED_REPLAY_FORMATS.graph2d,
          payload: replay as unknown as CanonicalJsonValue,
        },
      },
    }).project;
  }
  const before = graph().source.objects;
  const first = save();
  expect(first.workspace.entries.map((e) => e.module)).toEqual([
    "graph2d",
    "curve",
    "surface",
    "mesh",
  ]);
  expect(first.workspace.results[0].provenance.operation.type).toBe(
    "mesh.saved.curvature",
  );
  const revised = "M3DRingProfile[4,1,32]";
  const change = studyDraft(graph(), result(revised));
  if (change.type !== "create-parametric") throw Error("Expected meridian");
  a.commitScene(
    applyGraph2DAuthoring(graph(), {
      type: "edit-parametric",
      draft: change.draft,
      objectId,
    }),
    "edit-parametric",
  );
  expect(matchingProfile(graph(), result(examples.ring))).toBeUndefined();
  expect(matchingProfile(graph(), result(revised))).toBe(objectId);
  const next = save(first);
  expect(
    next.workspace.entries.filter((e) => e.module === "surface"),
  ).toHaveLength(2);
  expect(
    next.workspace.entries.filter((e) => e.module === "mesh"),
  ).toHaveLength(2);
  expect(() =>
    verifyMixedWorkspaceReplay(JSON.parse(JSON.stringify(next.workspace))),
  ).not.toThrow();
  expect(a.undo()?.source.objects).toEqual(before);
});
