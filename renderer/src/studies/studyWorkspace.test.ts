import { test, expect } from "vitest";
import { analyzePreview } from "./flowAnalysis";
import { computeMeshDifferentialGeometry } from "../mesh/meshDifferentialGeometry";
import { BoxGeometry } from "three";
import { handoff } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import { studyInput, studySelection, workspaceMatches, workspaceScope } from "./studyWorkspace";
import { readFlow, linkedCopy, checkedLinkedStudy } from "./meshFlowProject";

test("B50 bind exact source or preview, carry selected children, reject changed buffers", () => {
  const { body, patch } = boxPatch();
  const original = studyInput(body, undefined),
    preview = studyInput(body, patch);
  expect(original.count).toBe(12);
  expect(preview.count).toBe(18);
  expect(workspaceMatches(preview, original.mesh)).toBe(false);
  expect(workspaceMatches(preview, { ...patch.mesh, positions: patch.mesh.positions.slice() })).toBe(true);
  expect(studySelection(5, null)).toBe(5);
  expect(patch.parents[studySelection(5, null, patch)]).toBe(5);
  expect(studySelection(5, 0, patch)).toBe(0);
  const moved = patch.mesh.positions.slice();
  moved[0] += 0.01;
  expect(workspaceMatches(preview, { ...patch.mesh, positions: moved })).toBe(false);
  expect(workspaceMatches(preview, null)).toBe(false);
});
test("B50 leaving a temporary workspace restores the prior document exactly once", () => {
  const prior = { id: "previous", edits: ["weld"] };
  let active = prior;
  const scope = workspaceScope();
  scope.swap(active, (v) => (active = v), { id: "study", edits: [] });
  active.edits.push("subdivide");
  scope.restore();
  expect(active).toBe(prior);
  expect(active.edits).toEqual(["weld"]);
  active = { id: "new", edits: [] };
  scope.restore();
  expect(active.id).toBe("new");
});
test("reentering an owned scene keeps its adapter and a failed replacement can roll back all writes", () => {
  const prior = { label: "original", edits: ["weld"] };
  let active = prior;
  const scope = workspaceScope();
  const key = {};
  const publish = (next: typeof active) => scope.swap(active, value => { active = value; }, next);
  expect(scope.install(key, () => ({ label: "temporary", edits: [] }), publish)).toBe(true);
  active.edits.push("subdivide");
  expect(scope.install(key, () => { throw Error("duplicate preparation"); }, publish)).toBe(false);
  expect(active.edits).toEqual(["subdivide"]);
  expect(() => scope.install({}, () => { throw Error("bad input"); }, publish)).toThrow("bad input");
  expect(active.label).toBe("temporary");
  expect(() => scope.install({}, () => ({ label: "broken", edits: [] }), value => {
    publish(value);
    throw Error("publication failed");
  })).toThrow("publication failed");
  scope.restore();
  expect(active).toBe(prior);
  expect(() => scope.install(key, () => prior, publish)).toThrow("restored");
});
test("B50 old project recipes remain guided, full mode is validated", () => {
  const value = {
    version: 2,
    id: "box",
    fingerprint: "abc",
    revision: 1,
    face: 0,
    ring: false,
    step: "mesh",
    preview: false,
    camera: null,
    meshCamera: null,
  };
  expect(readFlow({ meshFlow: value })).toEqual(value);
  expect(readFlow({ meshFlow: { ...value, viewer: "full" } })?.viewer).toBe("full");
  expect(() => readFlow({ meshFlow: { ...value, viewer: "anything" } })).toThrow();
});

function boxPatch() {
  const box = new BoxGeometry(2, 3, 4);
  const body = handoff({
    id: "box",
    name: "Box",
    revision: 2,
    dataset: false,
    mesh: {
      label: "Box",
      source: { kind: "geometryObject", objectId: "box", objectName: "Box" },
      positions: Float32Array.from(box.attributes.position.array),
      indices: Uint32Array.from(box.index!.array),
    },
  });
  const patch = refine(inspectPatch(body.mesh), 5, false);
  return { body, patch };
}
test("B52 only native fields for this preview can supply a report", () => {
  const { body, patch } = boxPatch();
  const report = analyzePreview(body, patch);
  const fields = {
    quality: report.quality,
    curvature: computeMeshDifferentialGeometry(patch.mesh)!,
    fingerprint: report.refs.preview,
  };
  const merged = analyzePreview(body, patch, fields);
  expect(merged.fromWorkspace).toBe(true);
  expect(merged.quality).toBe(fields.quality);
  expect(merged.mean).toEqual(report.mean);
  const other = refine(inspectPatch(body.mesh), 4, false);
  expect(other.metrics.faces).toBe(patch.metrics.faces);
  expect(analyzePreview(body, other, fields).fromWorkspace).toBe(false);
  expect(
    analyzePreview(body, patch, { ...fields, quality: { ...fields.quality, faceCount: 12 } }).fromWorkspace,
  ).toBe(false);
});

import { revisionState, refreshPatch } from "./studyRevision";
test("B54 ignore unrelated bodies, invalidate changed geometry, reuse only verified triangle order", () => {
  const { body, patch } = boxPatch();
  expect(revisionState(body, body).state).toBe("current");
  expect(revisionState(body, null).state).toBe("missing");
  expect(revisionState(body, { ...body, revision: 3 }).state).toBe("changed");
  const moved = {
    ...body,
    mesh: { ...body.mesh, positions: body.mesh.positions.map((v, i) => (i % 3 ? v : v * 2)) },
  };
  expect(revisionState(body, moved).state).toBe("changed");
  const { refined } = refreshPatch(body, moved, patch, 5, false, 7);
  expect(refined.parents[7]).toBe(5);
  expect(refined.metrics.signed!).toBeCloseTo(patch.metrics.signed! * 2);
  const indices = body.mesh.indices!.slice();
  indices.reverse();
  expect(() =>
    refreshPatch(body, { ...moved, mesh: { ...moved.mesh, indices } }, patch, 5, false, 7),
  ).toThrow(/topology/);
  expect(() => refreshPatch(body, { ...moved, id: "else" }, patch, 5, false, 7)).toThrow(/topology/);
  expect(() => refreshPatch(body, moved, patch, 5, false, 1000)).toThrow(/mapping/);
});

import { captureDraft, draftMesh } from "./studyDraft";
test("B55 validate saved edits against the input, coordinates, indices and viewer", () => {
  const { body, patch } = boxPatch();
  const draft = captureDraft(body.fingerprint, patch.mesh);
  const saved = {
    version: 2,
    id: body.id,
    fingerprint: body.fingerprint,
    revision: body.revision,
    face: 5,
    ring: false,
    preview: false,
    step: "mesh",
    camera: null,
    meshCamera: null,
    geometryView: "full",
    viewer: "full",
    draft,
    overlay: false,
  };
  const recovered = readFlow({ meshFlow: JSON.parse(JSON.stringify(saved)) })!;
  expect(recovered.geometryView).toBe("full");
  expect(recovered.overlay).toBe(false);
  const copy = draftMesh(recovered.draft!, "Recovered");
  expect(copy.positions).toEqual(patch.mesh.positions);
  expect(copy.indices).toEqual(patch.mesh.indices);
  expect(copy.source.kind).toBe("detachedMesh");
  for (const bad of [
    { geometryView: "auto" },
    { viewer: "guided" },
    { overlay: 1 },
    { draft: { ...draft, input: "wrong" } },
    { draft: { ...draft, indices: [0, 1, 1234567] } },
    { draft: { ...draft, indices: [0, 0.5, 1] } },
    { draft: { ...draft, positions: draft.positions.map((x, i) => (i === 0 ? x + 1 : x)) } },
    { draft: { ...draft, uvs: [0, 1] } },
  ])
    expect(() => readFlow({ meshFlow: { ...saved, ...bad } })).toThrow();
  expect(() => captureDraft(body.fingerprint, { ...patch.mesh, indices: new Uint32Array(150003) })).toThrow(
    /50,000/,
  );
});
test("B55 a restored undo entry requires an exact linked result and input revision", () => {
  const { body, patch } = boxPatch(),
    copy = linkedCopy(body, patch, "result", false);
  const meshFlow = {
    version: 2,
    id: body.id,
    fingerprint: body.fingerprint,
    revision: body.revision,
    face: 5,
    ring: false,
    preview: true,
    step: "geometry",
    camera: null,
    meshCamera: null,
    geometryView: "full",
    viewer: "guided",
    analysis: {
      previewId: studyInput(body, patch).fingerprint,
      probe: 7,
      parent: 5,
      tube: false,
      station: null,
      camera: null,
    },
  };
  const saved = { meshApply: { id: copy.id, meshFlow } };
  expect(checkedLinkedStudy(saved, copy, body)).toEqual(meshFlow);
  expect(() => checkedLinkedStudy(saved, { ...copy, id: "unrelated" }, body)).toThrow();
  expect(() => checkedLinkedStudy(saved, { ...copy, mesh: body.mesh }, body)).toThrow();
  expect(() => checkedLinkedStudy(saved, linkedCopy(body, patch, "result", true), body)).toThrow();
  expect(() => checkedLinkedStudy(saved, copy, { ...body, revision: body.revision + 1 })).toThrow();
});
