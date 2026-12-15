import React from "react";
import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {instantiateMath3DProjectTemplate,viewerSourceFromDocument,createMathematicalDerivation,
  attachMathematicalDerivationToProject,mathematicalDerivationArtifactReference,readMathematicalDerivationArtifact,
  parseMathematicalExpression,structuralHash,serializeMath3DProject,parseMath3DProject,sha256Checksum,
  projectResourceInventory,verifyProjectResourceBytes,
  MATHEMATICAL_DERIVATION_ARTIFACT_ENCODING, createMixedWorkspaceDocument, replaceMath3DProjectWorkspace} from "@math3d/core";
import {captureProjectResources,exportProjectPackage,parseProjectPackage} from "../projects/projectResources";
import {createInMemoryArtifactRegistry} from "@math3d/kernel";
import {MathematicalDerivationInspector,ProjectMathematicalDerivationEvidence} from "../components/MathematicalDerivationInspector";
import {ProjectResultsBrowser} from "../components/ProjectResultsBrowser";
const base=instantiateMath3DProjectTemplate("derivative-study","mkb07-trace-persistence");
const source=viewerSourceFromDocument({identity:base.workspace.entries[0]!.expected});
function trace(maxSteps=128){
  const r=parseMathematicalExpression("x^2*sin(x)",[{id:"x",name:"x"}]);if(!r.ok)throw Error(r.diagnostic.message);
  return createMathematicalDerivation({kind:"differentiate",input:r.ast,variableId:"x",assumptions:[{kind:"domain",symbolId:"x",domain:"real"}]},{maxSteps});
}
describe("MK-B07 project derivation artifact persistence",()=>{
  it("attaches checked trace metadata to an existing source generation and preserves it on save/reopen",()=>{
    const t=trace(),p=attachMathematicalDerivationToProject(base,t,source);
    expect(p.project.identity.id).toBe(base.identity.id);expect(p.project.identity.revision).toBe(base.identity.revision+1);
    expect(p.project.workspace.entries).toEqual(base.workspace.entries);
    expect(p.result.provenance.source).toEqual(source);expect(p.result.summary.traceHash).toBe(t.traceHash);
    expect(p.artifact.contentHash).toBe(sha256Checksum(p.bytes));
    expect(attachMathematicalDerivationToProject(p.project,t,source).project).toEqual(p.project);
    const reopened=parseMath3DProject(serializeMath3DProject(p.project));
    expect(reopened).toEqual(p.project);expect(serializeMath3DProject(reopened)).not.toContain('"steps":[{"');
    const req=projectResourceInventory(reopened).find(r=>r.kind==="mathematical-derivation")!;
    expect(req.checksum).toBe(p.artifact.contentHash);expect(req.owners).toEqual([source.documentId]);
  });
  it("exports and cold-reopens the real Project package sidecar with exact replay",()=>{
    const t=trace(1),p=attachMathematicalDerivationToProject(base,t,source);
    const resources=captureProjectResources(p.project,r=>r.id===p.artifact.handle.artifactId?p.bytes:null);
    const raw=exportProjectPackage(p.project,resources),reopened=parseProjectPackage(raw);
    expect(reopened.project).toEqual(p.project);
    const ref=mathematicalDerivationArtifactReference(reopened.project.workspace.results.find(r=>r.resultId===p.result.resultId)!,reopened.project.workspace.artifacts.find(a=>a.handle.artifactId===p.artifact.handle.artifactId)!);
    const bytes=reopened.resources.bytes({id:ref.artifactId,kind:"mathematical-derivation"})!;
    expect(bytes).toEqual(p.bytes);expect(readMathematicalDerivationArtifact(ref,bytes)).toEqual(t);
    expect(readMathematicalDerivationArtifact(ref,bytes).coverage).toBe("truncated");
  });
  it("uses the existing artifact registry declaration and publication contract",()=>{
    const t=trace(),p=attachMathematicalDerivationToProject(base,t,source),registry=createInMemoryArtifactRegistry({resolveSource:id=>id===source.documentId?source:null});
    registry.declare({handle:p.artifact.handle,source,ownerId:"native-derivation",encoding:MATHEMATICAL_DERIVATION_ARTIFACT_ENCODING});
    const metadata=registry.publish({artifactId:p.artifact.handle.artifactId,source,ownerId:"native-derivation",bytes:p.bytes});
    expect(metadata.checksum).toBe(p.artifact.contentHash);expect(metadata.byteLength).toBe(p.bytes.length);
  });
  it("rejects stale document revisions, altered bytes and mismatched reference metadata",()=>{
    const t=trace(),p=attachMathematicalDerivationToProject(base,t,source);
    expect(()=>attachMathematicalDerivationToProject(base,t,{...source,structuralHash:structuralHash("stale")})).toThrow(/current Project/);
    const ref=mathematicalDerivationArtifactReference(p.result,p.artifact),tampered=p.bytes.slice();tampered[0]^=1;
    expect(()=>readMathematicalDerivationArtifact(ref,tampered)).toThrow(/checksum/);
    expect(()=>readMathematicalDerivationArtifact({...ref,recordedSteps:ref.recordedSteps+1},p.bytes)).toThrow(/provenance/);
    const req=projectResourceInventory(p.project).find(r=>r.kind==="mathematical-derivation")!;
    expect(()=>verifyProjectResourceBytes(req,tampered)).toThrow(/checksum/);
  });
  it("does not substitute any trace if its optional sidecar is missing",()=>{
    const p=attachMathematicalDerivationToProject(base,trace(),source),resources=captureProjectResources(p.project,()=>null);
    const reopened=parseProjectPackage(exportProjectPackage(p.project,resources));
    expect(reopened.project.workspace.results.find(r=>r.resultId===p.result.resultId)).toEqual(p.result);
    expect(reopened.resources.bytes({id:p.artifact.handle.artifactId,kind:"mathematical-derivation"})).toBeNull();
    const html=renderToStaticMarkup(<ProjectMathematicalDerivationEvidence project={reopened.project} result={p.result}/>);
    expect(html).toContain("Artifact reader unavailable");expect(html).not.toContain("Replay verified");
  });
  it("shows a real derivation inspector in Project Results and labels truncated traces",()=>{
    const p=attachMathematicalDerivationToProject(base,trace(1),source);
    const selectedProject=replaceMath3DProjectWorkspace(p.project,createMixedWorkspaceDocument({...p.project.workspace,results:[p.result,...p.project.workspace.results.filter(r=>r.resultId!==p.result.resultId)]}));
    const html=renderToStaticMarkup(<ProjectResultsBrowser project={selectedProject} inspection={null} titles={new Map()} canOpen={()=>true} onOpen={()=>{}} readResource={()=>p.bytes}/>);
    expect(html).toContain('data-testid="project-mathematical-derivation"');expect(html).toContain("Replay derivation");
    const ref=mathematicalDerivationArtifactReference(p.result,p.artifact);
    const t=readMathematicalDerivationArtifact(ref,p.bytes);
    const detail=renderToStaticMarkup(<MathematicalDerivationInspector trace={t}/>);
    expect(detail).toContain("Replay verified — truncated trace");expect(detail).toContain("differentiate-product");
    expect(detail).toContain("Step 1 of 1");
  });
});
