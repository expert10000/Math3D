import { describe, expect, it } from "vitest";
import { createMath3DProject, createMixedWorkspaceDocument, serializeMath3DProject, parseMath3DProject,
  renameMath3DProject, replaceMath3DProjectWorkspace, upsertMath3DProjectMeshReport, removeMath3DProjectMeshReport,
  createMeshReportSnapshot, parseMeshReportSnapshot, structuralHash, MESH_SELF_CROSSING_METHOD,
  type CanonicalJsonValue, type MeshSelfCrossingEvidence } from "@math3d/core";
import { createMeshAnalysisMeshIdentity, createMeshAnalysisResultStore, upsertMeshAnalysisResult } from "./analysisResultStore";
import { attachMeshSelfCrossingEvidence, createMeshReportBundle, meshReportGeometry, compareMeshReportBundles } from "./meshReportBundle";
import { checkMeshComponentSelfCrossings } from "./meshComponentCrossings";
import { computeMeshFaceComponents } from "./meshFaceComponents";
import { MeshDocumentAdapter } from "./meshDocumentAdapter";
import { meshReportBundleHtml, DEFAULT_MESH_PUBLICATION } from "./meshReportPublication";
import { computeMeshQualityReport } from "./meshQualityReport";
import type { SurfaceMeshData } from "./surfaceMesh";

const mesh: SurfaceMeshData={label:"Tetrahedron",source:{kind:"proceduralObjects"},normals:null,
  positions:Float32Array.from([0,0,0,1,0,0,0,1,0,0,0,1]),indices:Uint32Array.from([0,2,1,0,1,3,1,2,3,2,0,3])};
const identity=createMeshAnalysisMeshIdentity(mesh);
const workspace=()=>createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],results:[],artifacts:[],relations:[],committedSelection:null,constructions:[]});
const store=upsertMeshAnalysisResult(createMeshAnalysisResultStore(),{mesh:identity,kind:"quality",payload:computeMeshQualityReport(mesh),now:1});
const bundle=()=>createMeshReportBundle(mesh,identity,store,store.entries,1);
const snapshot=(id="snapshot1")=>createMeshReportSnapshot({id,name:"Before smoothing",createdAt:1,
  source:{meshId:identity.meshId,revision:identity.revision,key:identity.key,label:identity.label},evidence:JSON.parse(JSON.stringify(bundle())) as CanonicalJsonValue});

function foldedReport(budget?: number) {
  const folded: SurfaceMeshData = {
    label: "Folded bipyramid", source: mesh.source,
    positions: Float32Array.of(0,0,0, 2,0,0, 0,2,0, .25,.25,2, 1.5,.25,1),
    indices: Uint32Array.of(0,1,3, 1,2,3, 2,0,3, 1,0,4, 2,1,4, 0,2,4),
  };
  const document = MeshDocumentAdapter.fromMesh(folded).document();
  const report = createMeshReportBundle(folded, createMeshAnalysisMeshIdentity(folded), createMeshAnalysisResultStore(), {}, 1);
  report.documentSource = document.identity;
  const { meshId, revision, key, label } = report.source;
  const snapshotSource = { meshId, revision, key, label };
  const groups = computeMeshFaceComponents(folded.indices!, 5);
  const { count, examples, checkedPairs, resolvedPairs, totalPairs, complete } =
    checkMeshComponentSelfCrossings(folded.positions, folded.indices!, groups.faces, budget);
  const evidence: MeshSelfCrossingEvidence = {
    method: MESH_SELF_CROSSING_METHOD,
    source: { ...document.identity, resourceChecksum: document.source.resource.checksum },
    component: { firstFace: groups.components[0].firstFace, faceCount: groups.components[0].faceCount },
    count, examples, checkedPairs, resolvedPairs: resolvedPairs!, totalPairs, complete,
  };
  return { report, evidence, document, snapshotSource };
}

describe("recorded Mesh self-crossings", () => {
  it("round-trips both folded-shell pairs and their endpoints inside a Project snapshot", () => {
    const { report, evidence, document, snapshotSource } = foldedReport();
    const included = attachMeshSelfCrossingEvidence(report, document.identity, document.source.resource.checksum, evidence);
    expect(included.selfCrossingEvidence).toMatchObject({ count: 2, complete: true, resolvedPairs: 15, totalPairs: 15 });
    expect(evidence.examples.map(pair => [pair.firstFace, pair.secondFace]).sort()).toEqual([[1, 3], [1, 5]]);
    const savedSnapshot = createMeshReportSnapshot({ id: "folded", name: "Folded", createdAt: 1,
      source: snapshotSource, evidence: JSON.parse(JSON.stringify(included)) as CanonicalJsonValue });
    const project = upsertMath3DProjectMeshReport(createMath3DProject(workspace(), { stableKey: "folded", title: "Folded" }), savedSnapshot);
    const reopened = parseMath3DProject(serializeMath3DProject(project)).meshReports?.[0];
    expect(reopened).toEqual(savedSnapshot);
    expect(reopened?.evidence).toMatchObject({ selfCrossingEvidence: evidence });
  });

  it("retains a partial zero result only on the exact source document, revision and resource", () => {
    const { report, evidence, document, snapshotSource } = foldedReport(1);
    const { identity, source: { resource: { checksum } } } = document;
    expect(attachMeshSelfCrossingEvidence(report, identity, checksum, evidence).selfCrossingEvidence)
      .toMatchObject({ count: 0, complete: false, checkedPairs: 1, totalPairs: 15 });
    for (const other of [
      { ...identity, id: "another-mesh" },
      { ...identity, revision: identity.revision + 1 },
      { ...identity, structuralHash: "another-structural-hash" },
    ]) {
      expect(attachMeshSelfCrossingEvidence(report, other, checksum, evidence)).toBe(report);
    }
    expect(attachMeshSelfCrossingEvidence(report, identity, `sha256:${"f".repeat(64)}`, evidence)).toBe(report);
    const mismatchedReport = { ...report, documentSource: { ...identity, revision: identity.revision + 1 } };
    expect(attachMeshSelfCrossingEvidence(mismatchedReport, identity, checksum, evidence)).toBe(mismatchedReport);

    const included = attachMeshSelfCrossingEvidence(report, identity, checksum, evidence);
    const malformed = { ...included, selfCrossingEvidence: { ...evidence, source: { ...evidence.source, revision: identity.revision + 1 } } };
    expect(() => createMeshReportSnapshot({ id: "bad-revision", name: "Bad revision", createdAt: 1,
      source: snapshotSource, evidence: JSON.parse(JSON.stringify(malformed)) as CanonicalJsonValue })).toThrow(/self-crossing evidence/);
    expect(() => createMeshReportSnapshot({ id: "bad-coverage", name: "Bad coverage", createdAt: 1, source: snapshotSource,
      evidence: JSON.parse(JSON.stringify({ ...included, selfCrossingEvidence: { ...evidence, complete: true } })) as CanonicalJsonValue }))
      .toThrow(/self-crossing evidence/);
  });
});
describe("advanced Mesh reports",()=>{
  it("measures the full represented solid and qualifies completeness independently",()=>{
    const b=bundle();expect(b.geometry.find(r=>r.quantity==="Absolute signed-volume estimate")?.value).toBeCloseTo(1/6);
    expect(b.topology.find(r=>r.quantity==="Edges")?.value).toBe(6);
    expect(b.topology.find(r=>r.quantity.startsWith("Euler"))?.value).toBe(2);
    expect(b.coverage.find(r=>r.kind==="quality")?.status).toBe("current");
    expect(b.coverage.find(r=>r.kind==="curvature")?.status).toBe("not computed");expect(b.verification).toBeNull();
  });
  it("withholds volume for open, invalid and inconsistently wound faces",()=>{
    for(const indices of [Uint32Array.from([0,1,2]),Uint32Array.from([0,1,99]),Uint32Array.from([0,1,2,0,1,3,1,2,3,2,0,3])])
      expect(meshReportGeometry({...mesh,indices}).geometry.find(r=>r.quantity==="Absolute signed-volume estimate")?.value).toBeNull();
  });
  it("keeps volume translation invariant and supports very small valid triangles",()=>{
    const translated={...mesh,positions:Float32Array.from(mesh.positions,(v)=>v+100000)};
    expect(meshReportGeometry(translated).geometry.find(r=>r.quantity==="Absolute signed-volume estimate")?.value).toBeCloseTo(1/6);
    const small=meshReportGeometry({...mesh,positions:Float32Array.from(mesh.positions,v=>v*1e-10)});
    expect(small.topology.find(r=>r.quantity==="Degenerate faces")?.value).toBe(0);
    expect(small.geometry.find(r=>r.quantity==="Absolute signed-volume estimate")?.value).toBeGreaterThan(0);
  });
  it("preserves immutable snapshots through Project round trips, renaming and workspace updates",()=>{
    const project=createMath3DProject(workspace(),{stableKey:"mesh-reports",title:"Reports"});
    const saved=upsertMath3DProjectMeshReport(project,snapshot());
    expect(saved.identity.structuralHash).not.toBe(project.identity.structuralHash);
    expect(parseMath3DProject(serializeMath3DProject(saved)).meshReports).toEqual([snapshot()]);
    expect(renameMath3DProject(saved,"Renamed").meshReports).toEqual(saved.meshReports);
    expect(replaceMath3DProjectWorkspace(saved,saved.workspace).meshReports).toEqual(saved.meshReports);
    expect(()=>upsertMath3DProjectMeshReport(saved,snapshot())).toThrow(/immutable/);
    expect(removeMath3DProjectMeshReport(saved,"snapshot1").meshReports).toBeUndefined();
    expect(()=>parseMath3DProject(JSON.stringify({...saved,meshReports:[{...snapshot(),name:"Tampered"}]}))).toThrow();
  });
  it("rejects corrupted sources, active figures, malformed evidence and excessive archives",()=>{
    const s=snapshot();expect(()=>parseMeshReportSnapshot({...s,checksum:"sha256:wrong"})).toThrow();
    const malicious={...(s.evidence as object),figures:[{dataUrl:"data:image/svg+xml,<script/>"}]};
    expect(()=>createMeshReportSnapshot({...s,evidence:malicious as CanonicalJsonValue})).toThrow(/PNG or JPEG/);
    const wrong={...s,source:{...s.source,key:"wrong"},checksum:structuralHash({source:{...s.source,key:"wrong"},evidence:s.evidence})};
    expect(()=>parseMeshReportSnapshot(wrong)).toThrow();
    let project=createMath3DProject(workspace(),{stableKey:"limit",title:"Limit"});
    for(let i=0;i<8;i++)project=upsertMath3DProjectMeshReport(project,snapshot(`snapshot${i}`));
    expect(()=>upsertMath3DProjectMeshReport(project,snapshot("ninth"))).toThrow(/eight/);
  });
  it("compares only matching quantities and units, including undefined zero-baseline percentages",()=>{
    const before=bundle(),after=bundle();after.geometry=after.geometry.map(r=>r.quantity==="Vertices"?{...r,value:8}:r);
    const comparison=compareMeshReportBundles(before,after);
    expect(comparison.rows.find(r=>r.quantity==="Vertices")).toMatchObject({before:4,after:8,delta:4,percent:100});
    expect(comparison.rows.find(r=>r.quantity==="Boundary edges")?.percent).toBeNull();
    after.geometry=[{quantity:"Vertices",value:8,unit:"different"}];
    expect(compareMeshReportBundles(before,after).rows.some(r=>r.quantity==="Vertices")).toBe(false);
  });
  it("exports offline section-configurable visual reports and escapes annotations",()=>{
    const b=bundle();const html=meshReportBundleHtml(b,{...DEFAULT_MESH_PUBLICATION,title:"<script>unsafe</script>",notes:"<img onerror=alert(1)>"});
    expect(html).toContain("&lt;script&gt;");expect(html).not.toContain("<script>");
    expect(html).toContain("<svg");expect(html).toContain("Numerical reference verification");expect(html).toContain("Not run");
    const selected=meshReportBundleHtml(b,{...DEFAULT_MESH_PUBLICATION,sections:["overview"]});
    expect(selected).not.toContain("<svg");expect(selected).not.toContain("<h2>Recorded analysis results");
  });
  it("histogram bins account for every valid sample",()=>{
    for(const field of bundle().reports[0].distributions)expect(field.histogram.reduce((sum,b)=>sum+b.count,0)).toBe(field.count);
  });
});
