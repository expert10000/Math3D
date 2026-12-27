import { describe, expect, it } from "vitest";
import { createMixedWorkspaceDocument, createMath3DProject, serializeMath3DProject, parseMath3DProject, renameMath3DProject, replaceMath3DProjectWorkspace, normalizeMixedWorkspaceDocument } from "@math3d/core";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, emptyCurveScene, editSceneCurve, curveFromSceneDefinition, curveSceneDocument, curveSceneNavigationTarget, attachCurveWorkspace, scenePreview, commitScenePreview, sceneOriginStatus, sceneIntersections, curvePlainJson, sceneFromNativeDocuments } from "./curveScene";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace, serializeCurveAnalysisWorkspace } from "./persistence";
import { DEFAULT_CURVE_MESH_SETTINGS, createDerivedCurveMesh, createCurveMeshRecord } from "./curveMesh";
import { CurveDocumentAdapter } from "./curveDocumentAdapter";
import { parseCurveMeshState } from "./curveMeshPersistence";
import { inspectProjectCompatibility } from "../projects/projectTransfer";
const definition = (y = "t") => adaptCurveDefinition({ id: "draft", revision: 1, label: "Source", representation: "parametric", dimension: 2, domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, expressions: { x: "t", y }, units: { position: "m", parameter: "s", angle: "rad" } });
const pair = () => { let scene = addSceneCurve(emptyCurveScene(), definition(), null, { id: "A", name: "Ascending" }); scene = addSceneCurve(scene, definition("1-t"), null, { id: "B", name: "Descending" }); return { ...scene, selectedIds: ["A", "B"] }; };
const empty = () => createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [], artifacts: [], relations: [], committedSelection: null, constructions: [] });
describe("project-owned Curve scene", () => {
    it("flags an inward offset crossing with both source parameters and retains the warning offline", () => {
        const parabola = adaptCurveDefinition({ id: "parabola", revision: 1, label: "Parabola", representation: "parametric", dimension: 2,
            domain: { ...definition().domain, min: -2, max: 2 }, expressions: { x: "t", y: "t^2" } });
        const scene = addSceneCurve(emptyCurveScene(), parabola, null, { id: "parabola" });
        const preview = scenePreview(scene, "offset", { distance: 1 });
        expect(preview.status).toBe("warning");
        const hit = preview.warnings.find(warning => warning.code === "offset-contact");
        expect(hit?.parameter).toBeCloseTo(-Math.sqrt(3) / 2, 5);
        expect(hit?.message).toContain("Possible offset crossing between t = -0.866");
        const crossing = preview.branches[0].eval(Math.sqrt(3) / 2);
        expect(crossing).toEqual({ x: expect.closeTo(0, 6), y: expect.closeTo(1.25, 6) });
        const saved = commitScenePreview(scene, preview);
        const restored = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(createCurveAnalysisWorkspaceDocument({ scene: saved })));
        expect(restored.scene.entries.at(-1)?.definition.warnings).toContain(hit?.message);
        expect(scenePreview(scene, "offset", { distance: -1 }).warnings.some(w => w.code === "offset-contact")).toBe(false);
        expect(scene.entries).toHaveLength(1);
    });

    it("restores authored scene ownership while native display copies defer to replay editors", () => {
        const scene = pair(), document = curveSceneDocument(scene.entries[1]);
        const restored = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(createCurveAnalysisWorkspaceDocument({ scene })));
        expect(curveSceneNavigationTarget(restored.scene, document.identity.id, true)).toEqual(scene.entries[1]);
        const nativeDisplay = sceneFromNativeDocuments([document]);
        expect(nativeDisplay.entries[0].documentId).toBe(document.identity.id);
        expect(curveSceneNavigationTarget(nativeDisplay, document.identity.id, true)).toBeNull();
        expect(curveSceneNavigationTarget(nativeDisplay, document.identity.id, false)).toEqual(nativeDisplay.entries[0]);
        expect(curveSceneNavigationTarget(scene, "missing", true)).toBeNull();
    });
    it("keeps independent source identities and evaluates portable definitions", () => {
        const scene = pair();
        expect(scene.entries.map(e => e.id)).toEqual(["A", "B"]);
        expect(curveFromSceneDefinition(scene.entries[0].definition).eval(.25)).toEqual({ x: .25, y: .25 });
        expect(curveFromSceneDefinition(scene.entries[1].definition).eval(.25)).toEqual({ x: .25, y: .75 });
        expect(curveSceneDocument(scene.entries[0]).identity.id).not.toBe(curveSceneDocument(scene.entries[1]).identity.id);
    });
    it("renames without invalidating mathematical evidence and locks structural edits", () => {
        const scene = pair(), fingerprint = scene.entries[0].definition.fingerprint;
        const renamed = editSceneCurve(scene, "A", { name: "Renamed", group: "Study" });
        expect(renamed.entries[0].definition.fingerprint).toBe(fingerprint);
        expect(curveSceneDocument(renamed.entries[0]).metadata.title).toBe("Renamed");
        const locked = editSceneCurve(renamed, "A", { locked: true });
        expect(() => editSceneCurve(locked, "A", { definition: definition("t*t") })).toThrow(/Unlock/);
        expect(editSceneCurve(locked, "A", { visible: false }).entries[0].visible).toBe(false);
        expect(scene.entries[0].name).toBe("Ascending");
    });
    it("retains complete source data and increments source revisions for real edits", () => {
        const scene = pair(), edited = editSceneCurve(scene, "A", { definition: definition("t*t") });
        expect(edited.entries[0].definition.identity.curveRevision).toBe(2);
        expect(curveFromSceneDefinition(edited.entries[0].definition).eval(.5).y).toBe(.25);
        expect(curveSceneDocument(edited.entries[0]).identity.revision).toBe(2);
        const bezier = adaptCurveDefinition({ id: "b", revision: 1, label: "Bezier", representation: "bezier", dimension: 2, domain: definition().domain, degree: 2, controlPoints: [[0, 0], [1, 1], [2, 0]] });
        const stored = addSceneCurve(scene, bezier, null, { id: "bezier" });
        expect(curveFromSceneDefinition(stored.entries.at(-1)!.definition).eval(.5)).toEqual({ x: 1, y: .5 });
        const project = createMath3DProject(attachCurveWorkspace(empty(), createCurveAnalysisWorkspaceDocument({ scene: stored })), { stableKey: "authored-spline" });
        expect(inspectProjectCompatibility(project).canOpenWorkspace).toBe(true);
    });
    it("joins two distinct sources, freezes sampled geometry, and detects stale lineage", () => {
        let scene = pair();
        scene = editSceneCurve(scene, "B", { definition: { ...definition("t"), domain: { ...definition().domain, min: 1, max: 2 } } });
        const preview = scenePreview(scene, "join", { tolerance: .001 }), next = commitScenePreview(scene, preview), derived = next.entries.at(-1)!;
        expect(derived.origin?.sources.map(s => s.id)).toEqual(["A", "B"]);
        expect(derived.previewPoints?.length).toBe(257);
        expect(sceneOriginStatus(derived, next)).toBe("recorded");
        const changed = editSceneCurve(next, "A", { definition: definition("2*t") });
        expect(sceneOriginStatus(changed.entries.at(-1)!, changed)).toBe("stale");
        expect(next.entries.at(-1)!.previewPoints).toEqual(changed.entries.at(-1)!.previewPoints);
        expect(() => commitScenePreview(changed, preview)).toThrow(/source changed/);
    });
    it("migrates older native Curve generations without changing their document IDs", () => {
        const scene = editSceneCurve(pair(), "A", { definition: definition("t*t") }), doc = curveSceneDocument(scene.entries[0]);
        const migrated = sceneFromNativeDocuments([doc]);
        expect(curveSceneDocument(migrated.entries[0]).identity.id).toBe(doc.identity.id);
        expect(curveSceneDocument(migrated.entries[0]).source).toEqual(doc.source);
        expect(curveSceneDocument(migrated.entries[0]).identity.structuralHash).toBe(doc.identity.structuralHash);
        expect(migrated.entries[0].definition.identity.curveRevision).toBe(2);
        expect(curveFromSceneDefinition(migrated.entries[0].definition).eval(.5).y).toBe(.25);
    });
    it("keeps native Curve replay when attaching its display scene", () => {
        const doc = curveSceneDocument(pair().entries[0]);
        const adapter = new CurveDocumentAdapter(doc);
        adapter.commitSource({ ...doc.source, definition: { ...doc.source.definition, expressions: { x: "t", y: "t*t" } } });
        const replay = adapter.replayBundle();
        const entry = { module: "curve" as const, checkpoint: replay.checkpoint, expected: adapter.document().identity,
            replay: { format: "math3d.curve-replay.v1", payload: replay as never } };
        const workspace = createMixedWorkspaceDocument({ ...empty(), entries: [entry], activeDocumentIds: [doc.identity.id] });
        const attached = attachCurveWorkspace(workspace, createCurveAnalysisWorkspaceDocument({ scene: sceneFromNativeDocuments([doc]) }));
        expect(attached.entries[0]).toEqual(entry);
        expect(parseCurveAnalysisWorkspace(JSON.stringify(attached.curveWorkspace!.payload)).scene.entries).toHaveLength(0);
        expect(inspectProjectCompatibility(createMath3DProject(attached, { stableKey: "native-replay" })).canOpenWorkspace).toBe(true);
    });
    it("reports pair intersections with both true source parameters and sampled scope", () => {
        const result = sceneIntersections(pair());
        expect(result.points).toHaveLength(1);
        expect(result.points[0].x).toBeCloseTo(.5, 8);
        expect(result.points[0].tB).toBeCloseTo(.5, 8);
        expect(result.sources.map(s => s.id)).toEqual(["A", "B"]);
        expect(result.method).toContain("Tangencies and overlapping spans are not certified");
    });
    it("round-trips an entire project without the global Curves cache", () => {
        const state = createCurveAnalysisWorkspaceDocument({ scene: pair(), annotations: [{ id: "note", pickId: "p", identity: pair().entries[0].definition.identity, kind: "point", label: "Important point", value: "0.5", visible: true }] });
        const workspace = attachCurveWorkspace(empty(), state), project = createMath3DProject(workspace, { title: "Two-curve study", stableKey: "curve-project" });
        const renamed = renameMath3DProject(project, "Renamed project"), replaced = replaceMath3DProjectWorkspace(renamed, renamed.workspace), reopened = parseMath3DProject(serializeMath3DProject(replaced));
        const restored = parseCurveAnalysisWorkspace(JSON.stringify(reopened.workspace.curveWorkspace!.payload));
        expect(restored.scene).toEqual(state.scene);
        expect(restored.annotations).toEqual(state.annotations);
        expect(reopened.workspace.entries).toHaveLength(2);
        expect(reopened.workspace.entries[0].checkpoint.format).toBe("math3d.curve-document");
    });
    it("rejects corrupted attachments and loads earlier workspaces without a scene", () => {
        const workspace = attachCurveWorkspace(empty(), createCurveAnalysisWorkspaceDocument({ scene: pair() }));
        expect(normalizeMixedWorkspaceDocument({ ...workspace, curveWorkspace: { ...workspace.curveWorkspace, checksum: "invalid" } }).ok).toBe(false);
        expect(parseCurveAnalysisWorkspace('{"version":1,"definitions":[],"savedResults":[]}').scene).toEqual(emptyCurveScene());
        const bad = JSON.parse(serializeCurveAnalysisWorkspace(createCurveAnalysisWorkspaceDocument({ scene: pair() })));
        bad.scene.selectedIds = ["missing"];
        expect(() => parseCurveAnalysisWorkspace(JSON.stringify(bad))).toThrow(/selection/);
    });
    it("round-trips CurveMesh geometry and correspondence as typed arrays", () => {
        const source = pair().entries[0], settings = { ...DEFAULT_CURVE_MESH_SETTINGS, longitudinalResolution: 12, radialResolution: 8 };
        const record = createCurveMeshRecord(createDerivedCurveMesh({ definition: source.definition, curve: curveFromSceneDefinition(source.definition), settings }), "Tube");
        const state = createCurveAnalysisWorkspaceDocument({ scene: pair(), meshStates: { A: curvePlainJson({ settings, record }) } });
        const restored = parseCurveAnalysisWorkspace(serializeCurveAnalysisWorkspace(state)), mesh = parseCurveMeshState(restored.meshStates.A);
        expect(mesh.record?.payload.geometry.positions).toBeInstanceOf(Float32Array);
        expect(mesh.record?.payload.correspondence.sourceParameters).toBeInstanceOf(Float64Array);
        expect(Array.from(mesh.record!.payload.geometry.positions)).toEqual(Array.from(record.payload.geometry.positions));
    });
});
