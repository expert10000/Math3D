import { describe, it, expect } from "vitest";
import { createMixedWorkspaceDocument, createMath3DProject, serializeMath3DProject, parseMath3DProject } from "@math3d/core";
import { adaptCurveDefinition } from "./infrastructure";
import { addSceneCurve, emptyCurveScene, attachCurveWorkspace, editSceneCurve, curveFromSceneDefinition } from "./curveScene";
import { createCurveAnalysisWorkspaceDocument, parseCurveAnalysisWorkspace } from "./persistence";
import { recordSceneChange, appendWorkflowEvidence } from "./curveSceneEvidence";
import { parseWorkflowEvidence, workflowEvidenceHtml, workflowEvidenceCsv, makeWorkflowEvidence, workflowSource } from "./curveWorkflowEvidence";
import { createCurveReportSnapshot, parseCurveReportSnapshot } from "./curveReportSnapshot";
import { curveReportPublicationHtml } from "./curveReportPublication";
import { analyzeCurveReport } from "./curveReportAnalysis";
const source = () => addSceneCurve(emptyCurveScene(), adaptCurveDefinition({ id: "a", label: "Source <A>", revision: 1, representation: "parametric", dimension: 2, expressions: { x: "t", y: "t*t" }, domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false } }), null, { id: "A" });
describe("retained workflow evidence and publication", () => {
    it("archives before/after definitions and survives a native project without caches", () => {
        const state = createCurveAnalysisWorkspaceDocument({ scene: source() }), next = editSceneCurve(state.scene, "A", { definition: { ...state.scene.entries[0].definition, source: { familyId: "parametric", expressions: { x: "t", y: "2*t" } } } }), recorded = recordSceneChange(state, next, "Edited source", "source-edit", { reason: "test" }), e = recorded.sceneEvidence[0];
        expect(e.sources.map(s => s.revision)).toEqual([1, 2]);
        expect(e.rows[0][3]).not.toBe(e.rows[0][4]);
        const empty = createMixedWorkspaceDocument({ entries: [], activeDocumentIds: [], results: [], artifacts: [], relations: [], committedSelection: null, constructions: [] }), project = createMath3DProject(attachCurveWorkspace(empty, recorded), { stableKey: "workflow" });
        const restored = parseMath3DProject(serializeMath3DProject(project)), workspace = parseCurveAnalysisWorkspace(JSON.stringify(restored.workspace.curveWorkspace!.payload));
        expect(workspace.sceneEvidence).toEqual(recorded.sceneEvidence);
        expect(curveFromSceneDefinition(workspace.sceneEvidence[0].sources[0].definition).eval(.5).y).toBe(.25);
    });
    it("retains workflow studies in immutable report snapshots after journal removal", () => {
        const state = createCurveAnalysisWorkspaceDocument({ scene: source() }), d = state.scene.entries[0].definition, e = makeWorkflowEvidence({ kind: "contacts", label: "Contacts <script>", sources: [workflowSource(d)], settings: { tolerance: .0001 }, method: "Numerical residuals", warnings: ["Not a proven error bound"], summary: { residual: 0 }, columns: ["t", "residual"], rows: [[.5, 0]], series: [{ label: "Residual", xLabel: "t", yLabel: "m", points: [{ x: 0, y: 1 }, { x: .5, y: null }, { x: 1, y: 0 }] }] });
        const withEvidence = appendWorkflowEvidence(state, e), snapshot = createCurveReportSnapshot({ id: "snapshot", name: "Source study", createdAt: 0, definition: d, analysis: analyzeCurveReport(d, curveFromSceneDefinition(d), { samples: 65 }), results: [], reliability: null, viewerImage: null, publication: { title: "Study", author: "", notes: "", landscape: false }, workflows: withEvidence.sceneEvidence });
        const archived = parseCurveReportSnapshot(JSON.parse(JSON.stringify(snapshot)));
        withEvidence.sceneEvidence.length = 0;
        expect(archived.workflows).toHaveLength(1);
        const html = curveReportPublicationHtml(archived);
        expect(html).toContain("Retained workflow studies");
        expect(html).toContain("Contacts &lt;script&gt;");
        expect(html).not.toContain("Contacts <script>");
        expect(workflowEvidenceCsv(e)).toContain('"0.5","0"');
    });
    it("rejects mismatched provenance and malformed source definitions", () => {
        const state = createCurveAnalysisWorkspaceDocument({ scene: source() }), next = editSceneCurve(state.scene, "A", { definition: { ...state.scene.entries[0].definition, source: { familyId: "parametric", expressions: { x: "t", y: "2*t" } } } }), e = recordSceneChange(state, next, "Edit", "source-edit", {}).sceneEvidence[0];
        expect(() => parseWorkflowEvidence({ ...e, sources: [{ ...e.sources[0], revision: 100 }] })).toThrow(/generation/);
        const bad = JSON.parse(JSON.stringify(e));
        delete bad.sources[0].definition.units;
        expect(() => parseWorkflowEvidence(bad)).toThrow();
        expect(workflowEvidenceHtml(e)).toContain("Source &lt;A&gt;");
    });
});
