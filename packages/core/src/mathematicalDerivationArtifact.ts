import { canonicalJsonStringify, createStableDocumentId, isStructuralHash, sha256Checksum,
  type StructuralHash } from "./documentIdentity";
import { createAnalysisResultEnvelope, type AnalysisResultEnvelope } from "./analysisResults";
import { isScientificSourceGeneration, type ScientificSourceGeneration } from "./scientificJobs";
import { createMixedWorkspaceDocument, type MixedWorkspaceArtifact } from "./mixedWorkspace";
import { replaceMath3DProjectWorkspace, type Math3DProject } from "./math3dProject";
import { MATHEMATICAL_DERIVATION_LIMITS, parseMathematicalDerivation, verifyMathematicalDerivation,
  type MathematicalDerivation } from "./mathematicalDerivation";
export const MATHEMATICAL_DERIVATION_ARTIFACT_ROLE="mathematical-derivation";
export const MATHEMATICAL_DERIVATION_ARTIFACT_ENCODING="math3d.mathematical-derivation.v1.json.utf8";
export const MATHEMATICAL_DERIVATION_OPERATION="math.derivation.record";
export type MathematicalDerivationArtifactReference=Readonly<{
  artifactId:string;byteLength:number;checksum:StructuralHash;traceHash:StructuralHash;resultHash:StructuralHash;inputHash:StructuralHash;recordedSteps:number;
  source:ScientificSourceGeneration;coverage:"complete"|"truncated";nativeStatus:string;
}>;
const identifier=(source:ScientificSourceGeneration,traceHash:StructuralHash)=>
  createStableDocumentId("math-derivation",{source,traceHash});
/** Create conventional result and artifact metadata; payload bytes stay external to Project JSON. */
export function createMathematicalDerivationArtifact(input:unknown,source:ScientificSourceGeneration){
  if(!isScientificSourceGeneration(source))throw new TypeError("Invalid source generation.");
  const verification=verifyMathematicalDerivation(input),trace=verification.trace;
  if(!trace)throw new TypeError(verification.message);
  const bytes=new TextEncoder().encode(canonicalJsonStringify(trace)),checksum=sha256Checksum(bytes);
  const artifactId=identifier(source,trace.traceHash),handle={artifactId,kind:"other" as const,role:MATHEMATICAL_DERIVATION_ARTIFACT_ROLE};
  const artifact:MixedWorkspaceArtifact=Object.freeze({handle:Object.freeze(handle),contentHash:checksum,byteLength:bytes.length});
  // The result is a replay record, not a certificate of a universally valid theorem.
  const result=createAnalysisResultEnvelope({resultId:artifactId,status:"recognized",
    provenance:{source,operation:{type:MATHEMATICAL_DERIVATION_OPERATION,algorithm:"native-derivation-replay",algorithmVersion:"1",parameters:{}},
      engine:{name:"math3d-native",version:"1"},elapsedMs:0},
    summary:{traceHash:trace.traceHash,resultHash:trace.resultHash,inputHash:trace.inputHash,nativeStatus:trace.nativeStatus,coverage:trace.coverage,recordedSteps:trace.steps.length},
    warnings:["This is native algorithm replay evidence, not an independent mathematical proof or source-extraction certificate.",
      ...(trace.coverage==="truncated"?["The derivation trace is truncated."]:[])],diagnostics:[],artifacts:[handle]});
  return Object.freeze({result,artifact,bytes});
}
/** Attach to the caller-selected current Project document generation, not a different revision. */
export function attachMathematicalDerivationToProject(project:Math3DProject,input:unknown,source:ScientificSourceGeneration){
  const entry=project.workspace.entries.find(e=>e.expected.id===source.documentId);
  if(!entry||entry.expected.revision!==source.revision||entry.expected.structuralHash!==source.structuralHash)
    throw new TypeError("Derivation source does not match the current Project document revision.");
  const publication=createMathematicalDerivationArtifact(input,source),{result,artifact,bytes}=publication;
  const old=project.workspace.results.find(r=>r.resultId===result.resultId);
  if(old){
    const manifest=project.workspace.artifacts.find(a=>a.handle.artifactId===artifact.handle.artifactId);
    if(canonicalJsonStringify(old)!==canonicalJsonStringify(result)||!manifest||canonicalJsonStringify(manifest)!==canonicalJsonStringify(artifact))
      throw new TypeError("Conflicting derivation artifact identity.");
    return Object.freeze({project,...publication});
  }
  if(project.workspace.results.filter(r=>r.provenance.operation.type===MATHEMATICAL_DERIVATION_OPERATION).length>=64)throw new TypeError("Too many Project derivation artifacts.");
  const workspace=createMixedWorkspaceDocument({...project.workspace,results:[...project.workspace.results,result],artifacts:[...project.workspace.artifacts,artifact]});
  return Object.freeze({project:replaceMath3DProjectWorkspace(project,workspace),result,artifact,bytes});
}
/** Resolve the expected sidecar metadata only from a linked, versioned result record. */
export function mathematicalDerivationArtifactReference(result:AnalysisResultEnvelope,artifact:MixedWorkspaceArtifact):MathematicalDerivationArtifactReference{
  const {traceHash,resultHash,inputHash,recordedSteps,nativeStatus,coverage}=result.summary;
  if(result.provenance.operation.type!==MATHEMATICAL_DERIVATION_OPERATION||result.provenance.operation.algorithm!=="native-derivation-replay"||
    result.provenance.operation.algorithmVersion!=="1"||!isStructuralHash(traceHash)||!isStructuralHash(resultHash)||!isStructuralHash(inputHash)||typeof recordedSteps!=="number"||!Number.isSafeInteger(recordedSteps)||recordedSteps<0||recordedSteps>MATHEMATICAL_DERIVATION_LIMITS.maxSteps||
    typeof nativeStatus!=="string"||!nativeStatus||!(coverage==="complete"||coverage==="truncated")||
    artifact.handle.kind!=="other"||artifact.handle.role!==MATHEMATICAL_DERIVATION_ARTIFACT_ROLE||
    artifact.handle.artifactId!==identifier(result.provenance.source,traceHash)||result.resultId!==artifact.handle.artifactId||
    result.artifacts.length!==1||canonicalJsonStringify(result.artifacts[0])!==canonicalJsonStringify(artifact.handle)||
    !isStructuralHash(artifact.contentHash)||typeof artifact.byteLength!=="number"||!Number.isSafeInteger(artifact.byteLength)||
    artifact.byteLength<1||artifact.byteLength>MATHEMATICAL_DERIVATION_LIMITS.maxBytes)throw new TypeError("Invalid derivation artifact provenance.");
  return Object.freeze({artifactId:artifact.handle.artifactId,byteLength:artifact.byteLength,checksum:artifact.contentHash,
    traceHash,resultHash,inputHash,recordedSteps,source:result.provenance.source,coverage,nativeStatus});
}
export function readMathematicalDerivationArtifact(reference:MathematicalDerivationArtifactReference,bytes:Uint8Array):MathematicalDerivation{
  if(!(bytes instanceof Uint8Array)||bytes.length!==reference.byteLength||bytes.length>MATHEMATICAL_DERIVATION_LIMITS.maxBytes||
    sha256Checksum(bytes)!==reference.checksum)throw new TypeError("Derivation artifact checksum or length mismatch.");
  const raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes),trace=parseMathematicalDerivation(raw);
  if(canonicalJsonStringify(trace)!==raw||trace.traceHash!==reference.traceHash||trace.resultHash!==reference.resultHash||
    trace.coverage!==reference.coverage||trace.nativeStatus!==reference.nativeStatus||trace.inputHash!==reference.inputHash||trace.steps.length!==reference.recordedSteps||
    identifier(reference.source,trace.traceHash)!==reference.artifactId)throw new TypeError("Derivation artifact disagrees with result provenance.");
  return trace;
}
