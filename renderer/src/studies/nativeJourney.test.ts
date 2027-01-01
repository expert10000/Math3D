import { BoxGeometry } from "three";
import { expect, test } from "vitest";
import { handoff, meshFingerprint } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import { changeBranch, checkSource, readFlow, saveJourney, startJourney, type FlowRecord } from "./meshFlowProject";
import { workspaceScope } from "./studyWorkspace";
import { captureDraft } from "./studyDraft";
import { comparisonModel } from "./comparisonModel";
import { faceWorkbook, replayFaceReport, replayFaceWorkbook } from "./journeyWorkbook";
import { journeyReading } from "./journeyFields";
import { captureComparisonMesh, readComparisonMesh, writeComparisonView } from "./comparisonCheckpoint";
import { analyzePreview } from "./flowAnalysis";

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

test("comparison resources retain indexed attributes and reject edited snapshots or camera records",()=>{
  const {body,frame,run}=fixture();
  const snapshot=captureComparisonMesh(body.mesh);
  const decoded=readComparisonMesh(snapshot,"Before repair",body.fingerprint,5);
  expect(decoded.uvs).toEqual(body.mesh.uvs);
  expect(decoded.indices).toEqual(body.mesh.indices);
  expect(()=>readComparisonMesh({...snapshot,checksum:"wrong"},"Before repair",body.fingerprint,5)).toThrow("changed");
  const view=writeComparisonView({revision:"preview/1",layout:"quad",width:65,linked:false,repair:true,
    poses:[frame.camera,{...frame.camera!,fov:42}]});
  const saved=saveJourney({...frame,comparisonView:view},run);
  expect(reopen(saved).comparisonView?.poses[1]?.fov).toBe(42);
  expect(()=>reopen({...saved,comparisonView:{...view,width:44}})).toThrow("checkpoint changed");
});

test("reconstructs the Workbook measurements and rejects altered sources and table data", () => {
  const {body,preview,saved} = fixture();
  const book = JSON.parse(JSON.stringify(faceWorkbook(saved,analyzePreview(body,preview),12)));
  const report=JSON.parse(journeyReading(saved,analyzePreview(body,preview),12));
  expect(replayFaceReport(report,saved,body)).toBe(7);
  expect(()=>replayFaceReport({...report,face:2},saved,body)).toThrow();
  expect(replayFaceWorkbook(book,body).analysis?.probe).toBe(7);
  expect(() => replayFaceWorkbook(book,{...body,revision:8})).toThrow("Source changed");
  book.payload.workbooks[0].stages[2].blocks[0].text = "Changed";
  expect(() => replayFaceWorkbook(book,body)).toThrow("changed");
});

test("compares the corresponding refined triangle and replays its exact indexed row", () => {
  const {body,preview} = fixture();
  const model = comparisonModel(inspectPatch(body.mesh),preview,"r7");
  const row = model.row(7);
  expect(row.parent).toBe(5);
  expect(row.before).toBeGreaterThan(0);
  expect(row.before).toBeLessThanOrEqual(1);
  expect(row.delta).toBeCloseTo(0,5);
  const checkpoint = model.checkpoint(7);
  expect(model.replay(JSON.parse(JSON.stringify(checkpoint)))).toBe(7);
  expect(() => model.replay({...checkpoint,revision:"r8"})).toThrow();
});

test("the full guide belongs to its branch and legacy view checkpoints still decode", () => {
  const { frame, run, saved } = fixture();
  expect(reopen(saved).journey?.guides).toBeUndefined();
  const full = saveJourney(frame, { ...run, split: { geometry: false, mesh: false }, guides: { geometry: false, mesh: true } });
  const branch = changeBranch(full);
  const native = saveJourney(branch, { ...branch.journey!, guides: { geometry: false, mesh: false } });
  const restored = reopen(changeBranch(native, 1));
  expect(restored.journey?.guides?.mesh).toBe(true);
  expect(reopen(changeBranch(restored, 2)).journey?.guides?.mesh).toBe(false);
  expect(() => reopen({ ...full, journey: { ...full.journey!, guides: { geometry: true, mesh: true } } })).toThrow("changed");
});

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

import { createEmptyGraph2DDocument, Graph2DPointTableStore } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { analyzePreview } from "./flowAnalysis";
import { faceProfile, journeyReading } from "./journeyFields";
import { readGuidedStudyReport } from "./guidedStudyEvidence";
import { linkedProfileScene, profileCursor, selectedProfile, selectLinkedTubeStation } from "./studyProfile";
import { tubePreviewKey } from "./tubeProfileSource";

test("Graph round trip uses exact face rows at repeated world x and reuses only a matching field", () => {
  const { body, preview } = fixture();
  const analysis = analyzePreview(body, preview);
  const key = tubePreviewKey(body, analysis.refs.preview);
  const profile = faceProfile(analysis, "angle", key, 7);
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("native-face-study"));
  const store = new Graph2DPointTableStore();
  const command = linkedProfileScene(adapter.document(), profile, body.id, body.revision, store);
  const graph = adapter.commitScene(command.scene, command.operation);
  const duplicate = profile.x.findIndex((x, i, xs) => xs.indexOf(x) !== i);
  expect(duplicate).toBeGreaterThan(0);
  expect(profile.x[duplicate]).toBeGreaterThan(7);
  const selection = selectLinkedTubeStation(graph, profile, body, duplicate, store);
  expect(selection?.probe?.rowId).toBe("row_" + (duplicate + 1));
  adapter.commitSelection(selection!);
  const cold = Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(adapter.exportReplay()))).document();
  const cursor = profileCursor(cold, selectedProfile(cold)!, key, store);
  expect(cursor?.location).toBe(duplicate);
  expect(selectLinkedTubeStation(cold, faceProfile(analysis, "curvature", key, 7), body, duplicate, store)).toBeNull();
  expect(selectLinkedTubeStation(cold, profile, body, duplicate, new Graph2DPointTableStore())).toBeNull();
  expect(selectLinkedTubeStation(cold, { ...profile, revisionKey: key + "!" }, body, duplicate, store)).toBeNull();
});

test("exported evidence reopens with real native measurements and rejects changed lineage", () => {
  const { body, preview, saved } = fixture();
  const t = performance.now();
  const analysis = analyzePreview(body, preview);
  const report = JSON.parse(journeyReading(saved, analysis, performance.now() - t));
  expect(readGuidedStudyReport(report, null)?.details).toMatchObject({
    sourceFace: 5, face: 7, angle: analysis.quality.fields.face.minimumAngleDeg[7], curvature: analysis.mean[7],
  });
  expect(readGuidedStudyReport({ ...report, sourceFace: 0 }, null)).toBeNull();
  expect(() => journeyReading({ ...saved, revision: 8 }, analysis, 0)).toThrow("current");
});

import { faceWorkbook } from "./journeyWorkbook";
import { parseWorkbookProject } from "../workbook/projectFormat";
import type { Workbook } from "@math3d/workbook";

test("native Workbook snapshot carries the exact verified report and face table through the bundle reader", () => {
  const { body, preview, saved } = fixture();
  const start = performance.now();
  const report = analyzePreview(body, preview);
  const elapsed = performance.now() - start;
  const file = faceWorkbook(saved, report, elapsed);
  const parsed = parseWorkbookProject(JSON.parse(JSON.stringify(file)))!;
  const book = parsed.payload.workbooks[0] as Workbook;
  expect(book.id).toBe(JSON.parse(journeyReading(saved, report, elapsed)).evidence.resultId);
  expect(book.stages.find(s => s.id === "visualize")!.blocks[0].documentContent)
    .toMatchObject({ kind: "table", rows: [["7", "5", expect.any(String),
      String(report.quality.fields.face.minimumAngleDeg[7]), String(report.mean[7] ?? "Withheld")]] });
});
