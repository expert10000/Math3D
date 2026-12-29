import { BoxGeometry } from "three";
import { expect, test } from "vitest";
import { handoff, meshFingerprint } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import { changeBranch, checkSource, readFlow, saveJourney, startJourney, type FlowRecord } from "./meshFlowProject";
import { workspaceScope } from "./studyWorkspace";
import { captureDraft } from "./studyDraft";

function fixture() {
  const box = new BoxGeometry(1.6, 1.2, 1);
  box.translate(8, 3, -5);
  const body = handoff({ id: "box", name: "Box", revision: 7, dataset: false,
    mesh: { positions: Float32Array.from(box.attributes.position.array), indices: Uint32Array.from(box.index!.array),
      uvs: Float32Array.from(box.attributes.uv.array), source: { kind: "geometryObject" }, label: "Box" } });
  const preview = refine(inspectPatch(body.mesh), 5, false);
  const camera = { position: { x: 8, y: 3, z: 10 }, target: { x: 8, y: 3, z: -5 }, up: { x: 0, y: 1, z: 0 }, fov: 56 };
  const frame: FlowRecord = { version: 2, id: body.id, revision: body.revision, fingerprint: body.fingerprint,
    face: 5, ring: false, preview: true, step: "analysis", camera, meshCamera: null, viewer: "full",
    analysis: { previewId: meshFingerprint(preview.mesh), probe: 7, parent: preview.parents[7],
      station: null, tube: false, camera } };
  const run = startJourney(body, "analysis");
  run.split.mesh = true;
  return { body, preview, frame, run, saved: saveJourney(frame, run) };
}
const reopen = (meshFlow: FlowRecord) => readFlow(JSON.parse(JSON.stringify({ meshFlow })))!;

test("restore the exact preview, split choice and FOV, keeping parked picks independent", () => {
  const { body, preview, saved } = fixture();
  expect(preview.metrics.faces).toBe(18);
  expect(preview.parents[7]).toBe(5);
  expect(preview.metrics.signed).toBeCloseTo(1.92, 5);
  const fork = changeBranch(reopen(saved));
  const edited = saveJourney({ ...fork, analysis: { ...fork.analysis!, probe: 0, parent: 0 } }, fork.journey!);
  const original = reopen(changeBranch(edited, 1));
  checkSource(original, body);
  expect(original.analysis).toEqual(saved.analysis);
  expect(original.journey?.split.mesh).toBe(true);
  expect(reopen(changeBranch(original, 2)).analysis?.probe).toBe(0);
  expect(() => changeBranch(changeBranch(changeBranch(original)))).toThrow("four");
});

test("cold replay refuses tampered frames, camera, draft, source generation and UV replacement", () => {
  const { body, preview, saved } = fixture();
  expect(() => reopen({ ...saved, ring: true })).toThrow("changed");
  expect(() => reopen({ ...saved, camera: { ...saved.camera!, up: { x: 0, y: 0, z: 1 } } })).toThrow("camera");
  const edited = reopen({ ...saved, draft: captureDraft(saved.analysis!.previewId, preview.mesh) });
  expect(edited.draft?.input).toBe(saved.analysis!.previewId);
  expect(() => changeBranch(edited)).toThrow("edits");
  expect(() => checkSource(saved, { ...body, revision: body.revision + 1 })).toThrow("changed");
  body.mesh.uvs![0] += 0.1;
  expect(() => checkSource(saved, body)).toThrow("attributes");
  const fork = changeBranch(saved);
  fork.journey!.parked[0].frame = fork;
  expect(() => readFlow({ meshFlow: fork })).toThrow("branch");
});

test("a failed compensator cannot strand older slots or repeat any cleanup", () => {
  const scope = workspaceScope();
  const calls: number[] = [];
  for (const i of [1, 2, 3]) scope.swap(i, n => {
    if (!n) return;
    calls.push(n);
    if (n === 2) throw Error("reset failed");
  }, 0);
  expect(() => scope.restore()).toThrow("incomplete");
  scope.restore();
  expect(calls).toEqual([3, 2, 1]);
});
