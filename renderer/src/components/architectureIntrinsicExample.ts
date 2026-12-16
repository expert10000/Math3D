import { createAtlasReference, createAtlasSurfaceDocument, prepareSurfaceDocumentDifferential, prepareMathematicalIntrinsicField,
  parseMathematicalExpression, type AtlasSurfaceReference, type CanonicalJsonValue } from "@math3d/core";
import { ARCHITECTURE_BUILD_REVISION } from "./architectureEvidence";
import type { ArchitectureWorkbookReceipt } from "./architectureWorkbook";

/** Explicit native pointwise example; the latitude chart differs from the colatitude textbook example. */
export function runArchitectureIntrinsicSphere(reference?:AtlasSurfaceReference,revision=ARCHITECTURE_BUILD_REVISION):ArchitectureWorkbookReceipt{
  const R=reference?.surfaceId==="sphere"?reference.parameters.R:2;
  const r=createAtlasReference("sphere",{R},[.4,.6],"K");
  const document=createAtlasSurfaceDocument(r),prepared=prepareSurfaceDocumentDifferential(document);
  if(prepared.status!=="ready")throw new TypeError("Native sphere chart unavailable.");
  const parsed=parseMathematicalExpression("sin(v)",[{id:"u",name:"u"},{id:"v",name:"v"}]);
  if(!parsed.ok)throw new TypeError("Reviewed intrinsic formula unavailable.");
  const result=prepareMathematicalIntrinsicField(prepared.plan,{kind:"scalar",components:[parsed.ast]}).evaluate(r.point!,
    {maxWork:200000,maxEvaluations:4},{deadlineMs:Date.now()+1000});
  const expected=-2*Math.sin(r.point![1])/(R*R),actual=result.laplaceBeltrami;
  const absoluteError=actual===null?null:Math.abs(actual-expected),tolerance=1e-9*Math.max(1,Math.abs(expected));
  const outcome=result.status!=="value"||absoluteError===null?"inconclusive":absoluteError<=tolerance?"pass":"fail";
  return {schemaVersion:1,kind:"native-intrinsic",buildRevision:revision,capturedAt:new Date().toISOString(),
    payload:JSON.parse(JSON.stringify({reference:r,source:document,provider:"Math3D native intrinsic differential",operator:"native.surface.laplace-beltrami",
      field:"sin(v)",point:r.point,expected,actual,absoluteError,tolerance,outcome,result,
      assumptions:"Regular sphere latitude chart, scalar f = sin(v); Δg f = −2 sin(v)/R². No provider or global proof claimed."})) as CanonicalJsonValue};
}
