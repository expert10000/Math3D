import { expect, test } from "vitest";
import { createEmptyGraph2DDocument, Graph2DPointTableStore, normalizeGraph2DDocument, structuralHash } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { BoxGeometry } from "three";
import { routeWallStation, type RouteInfo } from "./flowAnalysis";
import { handoff, meshFingerprint, type SourceBody } from "./meshHandoff";
import { inspectPatch, refine } from "./meshRefinement";
import { linkedProfileEvidence, linkedProfileEvidenceCsv, linkedProfileScene, matchesProfileSource, selectedProfile, profileCursor,
  selectLinkedTubeStation, tubeWallProfile, type LinkedProfile } from "./studyProfile";
import { resolveTubeProfile, tubePreviewKey } from "./tubeProfileSource";
import { readProfileEvidence } from "./profileEvidenceArchive";

const route: RouteInfo = {
  length: 6, stride: 2, area: 2, ideal: 12, fingerprint: "source",
  samples: [0, 2, 4].map((start, i) => ({
    start, end: start + 2, s: start + 1, lines: [], bend: i === 1, kappa: i === 1 ? .25 : 0,
  })),
  station: [0,0, 1,1, 2,2, null,null, 2,2, 1,1, 0,0, null,null],
};
const parents = [0,0,1,2,5,6,8,11,12,14];
const mean = [.5,.75,.1,null,.2,99,.3,.8,.9,110];

test("the standalone snapshot accepts checked older rows and refuses a forged selection", () => {
  const store = new Graph2DPointTableStore();
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("offline-profile"));
  const command = linkedProfileScene(adapter.document(), tubeWallProfile(route, parents, mean, "Outer", "current", 0), "tube", 2, store);
  const document = adapter.commitScene(command.scene, command.operation);
  const evidence = linkedProfileEvidence(document, selectedProfile(document)!, "current", store, null)!;
  expect(readProfileEvidence(JSON.stringify(evidence))).toEqual(evidence);
  const { evidenceHash, ...legacy } = evidence;
  expect(readProfileEvidence(JSON.stringify(legacy))).toEqual(legacy);
  expect(() => readProfileEvidence(JSON.stringify({ ...legacy,
    selection: { ...legacy.selection, kind: "exact", rowId: "row_1", x: 9 } }))).toThrow(/selected Graph row/);
  const damaged = JSON.parse(JSON.stringify(legacy));
  damaged.series[0].rows[0].y += 1;
  expect(() => readProfileEvidence(JSON.stringify(damaged))).toThrow(/table checksum/);
});

test("repair comparison keeps separate physical grids and selects only a current repaired station", () => {
  const store = new Graph2DPointTableStore();
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("repair-comparison"));
  const prior = adapter.commitMathInput("f(x)=x^2");
  const profile = tubeWallProfile(route, parents, mean, "Outer", "preview", 0);
  const repaired = { ...profile, series: [profile.series[0]], tubeStudy: { face: 2, ring: false } };
  const historical = { axis: repaired.axis, unit: repaired.unit, x: [1,2.5,4,5.5],
    source: { sourceId: "previousTube", revision: 2, fingerprint: structuralHash("original"),
      previewFingerprint: structuralHash("original preview") },
    series: [{ ...profile.series[0], label: "Before repair", values: [.75, null, .4, .3] }] };
  const command = linkedProfileScene(prior, repaired, "tube", 3, store, historical);
  const after = adapter.commitScene(command.scene, command.operation);
  const [before, current] = after.source.objects.slice(-2);
  if (before.kind !== "point-series" || current.kind !== "point-series") throw Error();
  expect(before.studyOrigin).toBeUndefined();
  expect(store.resolve(before.table)?.map(row => row.x)).toEqual([1,2.5,4,5.5]);
  expect(store.resolve(current.table)?.map(row => row.x)).toEqual([1,3,5]);
  expect(after.selection.objectId).toBe(current.id);
  expect(selectLinkedTubeStation(after, repaired, { id: "tube", revision: 3 }, 2, store)?.probe).toMatchObject({ x: 5, rowId: "row_3" });
  expect(selectLinkedTubeStation(after, repaired, { id: "tube", revision: 4 }, 2, store)).toBeNull();
  expect(selectLinkedTubeStation(after, repaired, { id: "tube", revision: 3 }, 1, store)).toBeNull();
  const picked = routeWallStation(route, parents[2]);
  expect(picked).toEqual({ index: 0, wall: "Outer" });
  expect(repaired.locations[picked!.index]).toBe(1); // The picked child is 2. The sampled peak represents the station.
  expect(selectLinkedTubeStation(after, repaired, { id: "tube", revision: 3 }, picked!.index, store)?.probe)
    .toMatchObject({ x: 1, rowId: "row_1", y: .75 });
  expect(routeWallStation(route, parents[8])).toEqual({ index: 0, wall: "Inner" });
  expect(routeWallStation(route, parents[9])).toBeNull();
  const parsed = normalizeGraph2DDocument(JSON.parse(JSON.stringify(after)));
  if (!parsed.ok) throw Error();
  const restored = parsed.value;
  expect(restored).toEqual(after);
  const coldTables = new Graph2DPointTableStore();
  coldTables.publish(store.resolve(before.table)!);
  coldTables.publish(store.resolve(current.table)!);
  const evidence = linkedProfileEvidence(restored, selectedProfile(restored)!, "preview", coldTables, null)!;
  expect(evidence.origin.historical).toMatchObject(historical.source);
  const archived = readProfileEvidence(JSON.stringify(evidence));
  expect(archived.historical?.rows.map(row => [row.x, row.y])).toEqual([[1,.75],[2.5,null],[4,.4],[5.5,.3]]);
  expect(archived.selection).toMatchObject({ kind: "exact", rowId: "row_1", location: 1 });
  expect(linkedProfileEvidenceCsv(archived)).toContain("historical-sample");
  const { evidenceHash, ...content } = evidence;
  const damaged = { ...content, historical: { ...content.historical!, rows: content.historical!.rows.slice(1) } };
  expect(() => readProfileEvidence(JSON.stringify({ ...damaged, evidenceHash: structuralHash(damaged) })))
    .toThrow(/table or its rows are invalid/);
  const currentTableOnly = new Graph2DPointTableStore();
  currentTableOnly.publish(store.resolve(current.table)!);
  const link = selectedProfile(restored)!;
  expect(profileCursor(restored, link, "preview", currentTableOnly)).toMatchObject({ location: 1 });
  expect(linkedProfileEvidence(restored, link, "preview", currentTableOnly, null)).toBeNull();
  expect(adapter.undo()?.source).toEqual(prior.source);
});

test("a replayed tube profile reconstructs only its exact visible refinement", () => {
  const box = new BoxGeometry();
  const mesh = {
    positions: Float32Array.from(box.attributes.position.array), indices: Uint32Array.from(box.index!.array),
    source: { kind: "geometryObject" as const }, label: "Fixture",
  };
  const body: SourceBody = { id: "route", name: "Fixture", dataset: true, revision: 3, mesh,
    route: { ...route, fingerprint: meshFingerprint(mesh) } };
  const source = handoff(body);
  const tubeStudy = { face: 2, ring: true };
  const preview = refine(inspectPatch(source.mesh), tubeStudy.face, tubeStudy.ring);
  const revisionKey = tubePreviewKey(source, meshFingerprint(preview.mesh));
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("tube-profile"));
  const store = new Graph2DPointTableStore();
  const profile = { ...tubeWallProfile(route, parents, mean, "Inner", revisionKey, 1), tubeStudy };
  const command = linkedProfileScene(adapter.document(), profile, body.id, body.revision, store);
  adapter.commitScene(command.scene, command.operation);
  const restored = Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(adapter.exportReplay()))).document();
  const link = selectedProfile(restored)!;
  expect(link.tubeStudy).toEqual(tubeStudy);
  expect(resolveTubeProfile(link, body)).toMatchObject({ recipe: tubeStudy, revisionKey, parents: preview.parents });
  expect(linkedProfileEvidence(restored, link, revisionKey, store, 1)?.origin.tubeStudy).toEqual(tubeStudy);
  expect(resolveTubeProfile(link, { ...body, revision: 4 })).toBeNull();
  expect(resolveTubeProfile(link, { ...body, portError: "Port moved" })).toBeNull();
  expect(resolveTubeProfile({ ...link, tubeStudy: { ...tubeStudy, ring: false } }, body)).toBeNull();
  mesh.positions[0] += .125;
  expect(resolveTubeProfile(link, body)).toBeNull();

  const corrupted = JSON.parse(JSON.stringify(restored));
  const origin = corrupted.source.objects[0].studyOrigin;
  origin.tubeStudy.face = 50_000;
  expect(normalizeGraph2DDocument(corrupted).ok).toBe(false);
  origin.tubeStudy = tubeStudy;
  origin.meshStudy = { stage: "quality" };
  expect(normalizeGraph2DDocument(corrupted).ok).toBe(false);
});

test("a selected Mesh convergence level carries its bounded recipe through replay", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("convergence"));
  const store = new Graph2DPointTableStore();
  const meshStudy = { stage: "path" as const, start: 1, end: 3, factor: .75, levels: 2 };
  const { scene, operation } = linkedProfileScene(adapter.document(), {
    source: "Mesh analysis", meshStudy, revisionKey: "fingerprint", locations: [0,1,2], initial: 0,
    axis: "Subdivision level", x: [0,1,2], unit: "u", series: [{ label: "Distance", color: "#075baf", values: [2,2,2] }],
  }, "square", 3, store);
  const graph = adapter.commitScene(scene, operation);
  adapter.commitSelection(profileCursor(graph, selectedProfile(graph)!, "fingerprint", store)!.selection!(2)!);
  const saved = Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(adapter.exportReplay()))).document();
  const link = selectedProfile(saved)!;
  expect(link.meshStudy).toEqual(meshStudy);
  const resolve = (source: { id: string; revision: number } | null, fingerprint: string) =>
    profileCursor(saved, link, matchesProfileSource(link, source) ? fingerprint : null, store);
  expect(resolve({ id: "square", revision: 3 }, "fingerprint")?.location).toBe(2);
  expect(resolve({ id: "square", revision: 4 }, "fingerprint")?.error).toMatch(/changed/);
  expect(resolve({ id: "another mesh", revision: 3 }, "fingerprint")?.error).toMatch(/changed/);
  expect(resolve(null, "fingerprint")?.error).toMatch(/changed/);
  expect(resolve({ id: "square", revision: 3 }, "changed")?.error).toMatch(/changed/);
  const corrupted = JSON.parse(JSON.stringify(saved));
  corrupted.source.objects[0].studyOrigin.meshStudy.levels = 100;
  expect(normalizeGraph2DDocument(corrupted).ok).toBe(false);
});

test("the peak profile distinguishes the reversed inner wall, gaps, child faces and caps", () => {
  const outer = tubeWallProfile(route, parents, mean, "Outer", "current", 0);
  expect(outer.x).toEqual([1,3,5]);
  expect(outer.locations).toEqual([1,null,4]);
  expect(outer.series[0].values).toEqual([.75,null,.2]);
  expect(outer.series[1].values).toEqual([0,.25,0]);
  expect(tubeWallProfile(route, parents, mean, "Inner", "current", 1).locations).toEqual([8,7,6]);
  expect(() => tubeWallProfile(route, [20], [0], "Inner", "v", null)).toThrow(/outside/);
});

test("a native profile command preserves unrelated plots, supports undo and checks actual row identity", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("profile"));
  const before = adapter.commitMathInput("f(x) = x^2");
  const store = new Graph2DPointTableStore();
  const profile = tubeWallProfile(route, parents, mean, "Outer", "current", 0);
  const { scene, operation } = linkedProfileScene(before, profile, "tube", 2, store);
  const after = adapter.commitScene(scene, operation);
  const link = selectedProfile(after)!;
  expect(after.source.objects).toHaveLength(before.source.objects.length + 2);
  expect(after.source.objects[0]).toEqual(before.source.objects[0]);
  expect(after.display.viewport).toEqual(before.display.viewport);
  expect(adapter.undo()?.source).toEqual(before.source);
  expect(adapter.redo()?.source).toEqual(after.source);
  const cursor = profileCursor(after, link, "current", store)!;
  expect(cursor.location).toBe(1);
  expect(cursor.selection!(1)).toBeNull();
  const input = cursor.selection!(2)!;
  const selected = adapter.commitSelection(input);
  expect(profileCursor(selected, link, "current", store)?.location).toBe(4);
  expect(profileCursor(selected, link, "new", store)?.error).toMatch(/changed/);
  expect(profileCursor(selected, link, "current", new Graph2DPointTableStore())?.error).toMatch(/unavailable/);
  const bad = { ...selected, selection: { ...input, probe: { ...input.probe!, x: 4.99 } } };
  expect(profileCursor(bad, link, "current", store)?.location).toBeNull();
  const wall = after.source.objects.at(-2)!;
  expect(wall.kind === "point-series" && store.resolve(wall.table)?.[1].y).toBe(null);
});

test("linked evidence preserves full paired rows, gaps and probe identity across a cold replay", () => {
  const tables = new Map<string, string>();
  const openTables = () => new Graph2DPointTableStore({
    read: id => tables.get(id) ?? null, write: (id, data) => { tables.set(id, data); },
  });
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("evidence"));
  const fixture = tubeWallProfile(route, parents, mean, "Outer", "current", 0);
  const command = linkedProfileScene(adapter.document(), fixture, "tube", 2, openTables());
  const doc = adapter.commitScene(command.scene, command.operation);
  const link = selectedProfile(doc)!;
  const wall = adapter.commitSelection({ objectId: link.ids[0], probe: null });
  adapter.commitSelection(profileCursor(wall, link, "current", openTables())!.selection!(2)!);
  const restored = Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(adapter.exportReplay()))).document();
  const origin = selectedProfile(restored)!;
  const evidence = linkedProfileEvidence(restored, origin, "current", openTables(), null)!;
  expect(evidence.origin).toMatchObject({ sourceId: "tube", sourceRevision: 2, axes: { x: "s (u)", yUnit: "u⁻¹" } });
  expect(evidence.selection).toMatchObject({ kind: "exact", rowId: "row_3", x: 5, y: .2, location: 4 });
  expect(evidence.series.map(series => series.rows[1])).toEqual([
    { id: "row_2", x: 3, y: null }, { id: "row_2", x: 3, y: .25 },
  ]);
  const csv = linkedProfileEvidenceCsv(evidence);
  expect(csv).toContain('"row_2","3","","","gap",""\r\n');
  expect(csv).toContain('"row_2","3","0.25","","unlinked-sample",""\r\n');
  expect(csv).toContain('"row_3","5","0.2","4","sample","exact"\r\n');
  expect(linkedProfileEvidence(restored, origin, "current", openTables(), 1)?.selection)
    .toMatchObject({ kind: "gap", rowId: "row_2", location: null });
  const wrongProbe = { ...restored, selection: { ...restored.selection, probe: { ...restored.selection.probe!, x: 4.99 } } };
  expect(linkedProfileEvidence(wrongProbe, origin, "current", openTables(), null)?.selection.kind).toBe("none");
  expect(linkedProfileEvidence(restored, origin, "stale", openTables(), null)).toBeNull();
  tables.delete(evidence.series[1].table.id);
  expect(linkedProfileEvidence(restored, origin, "current", openTables(), null)).toBeNull();
});

test("reopening two profiles restores the exact curve probe and the paired mesh station independently", () => {
  const tables = new Map<string, string>();
  const openTables = () => new Graph2DPointTableStore({
    read: id => tables.get(id) ?? null, write: (id, data) => { tables.set(id, data); },
  });
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("profiles"));
  const publish = (profile: LinkedProfile, id: string) => {
    const { scene, operation } = linkedProfileScene(adapter.document(), profile, id, 7, openTables());
    return adapter.commitScene(scene, operation);
  };
  const mesh = publish(tubeWallProfile(route, parents, mean, "Outer", "refinement", 0), "tube");
  const wallId = selectedProfile(mesh)!.ids[0];
  const curve = publish({ source: "Curves", revisionKey: "custom", initial: 0,
    locations: [0, .137, 1], x: [0, 2, 6], unit: "deg", axis: "s",
    series: [{ label: "Turns", color: "#00695f", values: [0, 23, 0] }] }, "section");
  const selection = profileCursor(curve, selectedProfile(curve)!, "custom", openTables())!.selection!(1)!;
  adapter.commitSelection(selection);
  const reopened = Graph2DCommandAdapter.restore(JSON.parse(JSON.stringify(adapter.exportReplay())));
  const doc = reopened.document(), link = selectedProfile(doc)!;
  expect(doc.selection).toEqual(selection);
  expect(link).toMatchObject({ sourceId: "section", sourceRevision: 7, source: "Curves" });
  expect(profileCursor(doc, link, "custom", openTables())?.location).toBe(.137);
  const wall = reopened.commitSelection({ objectId: wallId, probe: null });
  const pair = selectedProfile(wall)!;
  expect(pair).toMatchObject({ sourceId: "tube", sourceRevision: 7, source: "Mesh analysis" });
  const cursor = profileCursor(wall, pair, "refinement", openTables())!;
  expect(cursor.location).toBe(1);
  expect(cursor.selection!(1)).toBeNull();
  reopened.commitSelection(cursor.selection!(2)!);
  const saved = JSON.parse(JSON.stringify(reopened.document()));
  const restored = new Graph2DCommandAdapter(saved).document();
  expect(profileCursor(restored, selectedProfile(restored)!, "refinement", openTables())?.location).toBe(4);
  saved.source.objects[0].studyOrigin.locations[0] = .5;
  expect(normalizeGraph2DDocument(saved).ok).toBe(false);
  saved.source.objects[0].studyOrigin.locations[0] = 3;
  expect(profileCursor(saved, selectedProfile(saved)!, "refinement", openTables())?.error).toMatch(/changed/);
  saved.source.objects[2].studyOrigin.locations[1] = 1.1;
  expect(normalizeGraph2DDocument(saved).ok).toBe(false);
});
