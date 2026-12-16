import { canonicalJsonStringify, structuralHash, createAtlasReference, matchAtlasSurfaceDocument, atlasReferenceUrl,
  type AtlasSurfaceGrid, type AtlasSurfaceReference, type SurfaceDocument, type CanonicalJsonValue } from "@math3d/core";
import { WORKBOOK_STAGE_ORDER, normalizeWorkbookDocumentContent, createBlockDependencySource, validateWorkbookDependencies,
  type Workbook, type WorkbookBlock } from "@math3d/workbook";
import { ARCHITECTURE_BUILD_REVISION, evidenceRevision, normalizeArchitectureRevision, qualifyArchitectureEvidence } from "./architectureEvidence";
import { prepareArchitectureExample, compareArchitectureExample, type ArchitectureExample, type retainArchitectureExample } from "./architectureExamples";

const marker="Math3D architecture evidence v1";
const json=(value:unknown):CanonicalJsonValue=>JSON.parse(JSON.stringify(value));
const row=(key:string,value:unknown):string[]=>[key,typeof value==="string"?value:JSON.stringify(value)??"unknown"];
const id=()=>crypto.randomUUID();
export type ArchitectureWorkbookReceipt=Readonly<{schemaVersion:1;kind:"workflow-example"|"native-atlas"|"native-intrinsic";buildRevision:string|null;capturedAt:string;payload:CanonicalJsonValue}>;
function newEvidenceWorkbook(title:string,receipt:ArchitectureWorkbookReceipt,summary:string[][],tables:WorkbookBlock[],makeId:()=>string=id):Workbook{
  const evidence=canonicalJsonStringify(receipt);
  if(evidence.length>1_000_000)throw new RangeError("Evidence exceeds the bounded Workbook snapshot limit.");
  const text=(title:string,body:string):WorkbookBlock=>({id:makeId(),type:"text",title,text:body});
  const table=(title:string,columns:string[],rows:string[][]):WorkbookBlock=>({id:makeId(),type:"text",title,
    documentContent:normalizeWorkbookDocumentContent({schemaVersion:1,kind:"table",caption:title,columns,rows})});
  const workbook:Workbook={id:makeId(),title,updatedAt:Date.now(),stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:[]}))};
  const source=text("Evidence source and assumptions","Historical mathematical observation. Not a current Project result or release qualification. Use Projects → Add Workbook to adopt this snapshot without overwriting an existing Workbook.");
  const identity=table("Run identity, inputs and comparison",["Field","Value"],summary);
  const artifact=text(marker,canonicalJsonStringify({receipt,hash:structuralHash(receipt)}));
  workbook.stages[0].blocks.push(source,identity);
  workbook.stages[1].blocks.push(...tables,artifact);
  const explain=text("Reproducibility","The embedded receipt contains the original inputs, actual outputs, expected reference and provenance. Local workflow IDs are historical identifiers; no separate local store is needed to read the snapshot. Verify the revision and repeat the computation before treating it as current.");
  workbook.stages[3].blocks.push(explain);
  workbook.dependencies=[{id:makeId(),targetBlockId:explain.id,source:createBlockDependencySource(workbook,artifact.id)}];
  validateWorkbookDependencies(workbook);
  return workbook;
}
/** Read saved snapshot after package import. Hash checks integrity, not trust/authenticity. */
export function readArchitectureWorkbookReceipt(workbook:Workbook,currentRevision=ARCHITECTURE_BUILD_REVISION){
  const blocks=workbook.stages.flatMap(stage=>stage.blocks).filter(block=>block.title===marker&&block.type==="text");
  if(blocks.length!==1||!blocks[0].text||blocks[0].text.length>1_100_000)throw new TypeError("Missing or oversized architecture evidence snapshot.");
  const value=JSON.parse(blocks[0].text) as {receipt:ArchitectureWorkbookReceipt;hash:string};
  const r=value.receipt;
  if(!r||r.schemaVersion!==1||!["workflow-example","native-atlas","native-intrinsic"].includes(r.kind)||
    (r.buildRevision!==null&&normalizeArchitectureRevision(r.buildRevision)!==r.buildRevision)||
    !Number.isFinite(Date.parse(r.capturedAt))||structuralHash(r)!==value.hash)throw new TypeError("Architecture evidence integrity/version mismatch.");
  const revisionStatus=r.buildRevision&&currentRevision?(r.buildRevision===currentRevision?"matching":"stale"):"unbound";
  return {receipt:r,hash:value.hash,revisionStatus};
}
export function workbookFromArchitectureExample(example:ArchitectureExample,saved:ReturnType<typeof retainArchitectureExample>,
  makeId:()=>string=id):Workbook{
  const step=saved.stored.steps[0];
  const revision=evidenceRevision(step?.sourceReference);
  const prepared=prepareArchitectureExample(example,revision);
  if(saved.stored.steps.length!==1||step.operationId!==example.operationId||step.implementationId!==prepared.operation.implementationId||
    step.operationVersion!==prepared.operation.version||step.sourceReference!==prepared.steps[0].sourceReference||
    JSON.stringify(step.resolvedInput)!==JSON.stringify(example.input)||JSON.stringify(step.resolvedParameters)!==JSON.stringify(example.parameters)||
    saved.evidence.runId!==saved.stored.id||saved.evidence.experimentId!==saved.stored.experimentId)
    throw new TypeError("Stored workflow receipt does not match the reviewed example.");
  const comparison=compareArchitectureExample(example,step.output);
  const status=qualifyArchitectureEvidence(comparison.outcome,revision,ARCHITECTURE_BUILD_REVISION);
  const receipt:ArchitectureWorkbookReceipt={schemaVersion:1,kind:"workflow-example",buildRevision:revision,capturedAt:saved.stored.savedAt,
    payload:json({example,provider:"native-workflow",workflow:saved.workflow,run:saved.stored,evidence:saved.evidence,comparison})};
  const summary=[row("Example",example.id+" v"+example.version),row("Operation",step.operationId),row("Implementation/version",step.implementationId+" / "+step.operationVersion),
    row("Run ID",saved.stored.id),row("Provider",example.provider),row("Build revision",revision??"unknown"),row("Observations",comparison.outcome+" ("+status+")"),
    row("Assumptions",example.assumptions),row("Input",example.input),row("Parameters",example.parameters),row("Reference",example.reference),
    row("Tolerance / units",example.tolerance+" "+example.units),row("Maximum error",comparison.maximumAbsoluteError)];
  const resultRows=Object.entries((comparison.actual??{}) as Record<string,unknown>).map(([key,v])=>row(key,v));
  const table:WorkbookBlock={id:makeId(),type:"text",title:"Observed result (compared fields)",documentContent:normalizeWorkbookDocumentContent({
    schemaVersion:1,kind:"table",caption:"Actual compared fields; complete typed output is in the receipt.",columns:["Output field","Observed value"],rows:resultRows})};
  return newEvidenceWorkbook(example.title+" — scientific evidence",receipt,summary,[table],makeId);
}
export function workbookFromAtlasGrid(reference:AtlasSurfaceReference,document:SurfaceDocument,grid:AtlasSurfaceGrid,
  makeId:()=>string=id,revision=ARCHITECTURE_BUILD_REVISION):Workbook{
  const r=createAtlasReference(reference.surfaceId,reference.parameters,reference.point,reference.metric);
  const match=matchAtlasSurfaceDocument(document);
  if(reference.version!==1||match.status!=="matched"||canonicalJsonStringify(match.reference.parameters)!==canonicalJsonStringify(r.parameters)||
    match.reference.surfaceId!==r.surfaceId||canonicalJsonStringify(grid.source)!==canonicalJsonStringify(document.identity)||
    grid.reference.surfaceId!==r.surfaceId||canonicalJsonStringify(grid.reference.parameters)!==canonicalJsonStringify(r.parameters))throw new TypeError("Atlas evidence belongs to a different source.");
  if(grid.samples.length!==grid.side**2||grid.side<3||grid.side>31||!["completed","partial"].includes(grid.status))throw new TypeError("Only completed/partial bounded Atlas samples can be captured.");
  const rows=grid.samples.map(s=>[...s.point,s.mask,s.values.K,s.values.H,s.expected?.K??null,s.expected?.H??null,s.errors?.K??null,s.errors?.H??null].map(v=>v===null?"Unavailable":String(v)));
  const tables:WorkbookBlock[]=[];
  for(let i=0;i<rows.length;i+=100)tables.push({id:makeId(),type:"text",title:"Curvature samples "+(i+1)+"–"+Math.min(i+100,rows.length),
    documentContent:normalizeWorkbookDocumentContent({schemaVersion:1,kind:"table",caption:"Actual and analytical values in scene units; invalid samples remain unavailable.",
      columns:["u","v","Mask","K","H","Expected K","Expected H","ΔK","ΔH"],rows:rows.slice(i,i+100)})});
  const compared=grid.analytical.compared;
  const outcome=grid.analytical.consistent===false?"fail":grid.status==="completed"&&compared===grid.samples.length&&grid.analytical.consistent===true?"pass":"inconclusive";
  const receipt:ArchitectureWorkbookReceipt={schemaVersion:1,kind:"native-atlas",buildRevision:revision,capturedAt:new Date().toISOString(),
    payload:json({reference:r,source:document,provider:"Math3D native differential geometry",operator:"sampleMathematicalSurfaceAtlas",atlasVersion:1,
      grid:{schemaVersion:grid.schemaVersion,side:grid.side,status:grid.status,reason:grid.reason,evaluations:grid.evaluations,work:grid.work,analytical:grid.analytical,
        samples:grid.samples.map(s=>({point:s.point,mask:s.mask,values:s.values,expected:s.expected,errors:s.errors}))},outcome,
      assumptions:"Regular chart only; declared orientation, open parameter grid, periodic seams not welded. Singular/degenerate samples remain unavailable.",
      tolerance:"1e-8 × max(1, |expected|), separately K and H; not full-surface certification.",launchUrl:atlasReferenceUrl(r)})};
  return newEvidenceWorkbook("Atlas "+r.surfaceId+" — curvature evidence",receipt,[
    row("Reference",r.surfaceId+" v"+r.version),row("Parameters",r.parameters),row("Probe",r.point??null),row("Metric",r.metric??"K"),
    row("Source identity",document.identity),row("Provider","Math3D native differential geometry"),row("Build revision",revision??"unknown"),
    row("Grid",grid.side+" × "+grid.side),row("Coverage",compared+" / "+grid.samples.length),row("Comparison",outcome),
    row("Max |ΔK|",grid.analytical.maxK),row("Max |ΔH|",grid.analytical.maxH),row("Tolerance","1e-8 × max(1, |expected|)"),
    row("Reference link",atlasReferenceUrl(r))],tables,makeId);
}

export function workbookFromIntrinsicSphere(receipt:ArchitectureWorkbookReceipt,makeId:()=>string=id):Workbook{
  if(receipt.kind!=="native-intrinsic"||!receipt.payload||typeof receipt.payload!=="object"||Array.isArray(receipt.payload))
    throw new TypeError("Invalid native intrinsic receipt.");
  const p=receipt.payload as Record<string,CanonicalJsonValue>;
  if(p.operator!=="native.surface.laplace-beltrami")throw new TypeError("Unsupported intrinsic receipt.");
  const summary=[row("Operator",p.operator),row("Provider",p.provider),row("Build revision",receipt.buildRevision??"unknown"),
    row("Reference",p.reference),row("Field",p.field),row("Parameters",p.point),row("Expected",p.expected),row("Actual",p.actual),
    row("Maximum absolute error",p.absoluteError),row("Tolerance",p.tolerance),row("Outcome",p.outcome),row("Assumptions",p.assumptions)];
  return newEvidenceWorkbook("Sphere — Laplace–Beltrami evidence",receipt,summary,[],makeId);
}
