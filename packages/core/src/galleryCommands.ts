import {createAtlasReference,createAtlasSurfaceDocument,matchAtlasSurfaceDocument,updateAtlasSurfaceDocument,
  type AtlasSurfaceReference} from "./mathematicalSurfaceAtlas";
import {nativeTorusPlot,prepareNativeSurface,runSurfaceCommand} from "./nativeSurfaceCommands";
import {parseSessionProgram} from "./languageParser";
import {structuralHash} from "./documentIdentity";
import {normalizeSurfaceDocument,type SurfaceDocument} from "./surfaceDocument";
import {graphExamples} from "./nativeGraphCommands";
import {solidExamples} from "./nativeSolidCommands";

export const galleryStudies=[
  ["Geometry · sphere and box",solidExamples[0],"Primitive geometry only. Materials and scene identity are omitted."],
  ["Graph · pole","Plot[1/x,{x,-1,1}]","Open at zero. Viewport settings are omitted."],
  ["Graph · planar curve",graphExamples[1],"Ordered parameter interval without display settings."],
  ["Graph · samples",graphExamples[2],"Points only. No analytic interpolation is inferred."],
  ["Quantum · pure state","M3DDensityMatrix[{1,0}]","Computational basis. No hardware run or noise model."],
  ["Topology · tetrahedral boundary","M3DBettiNumbers[{{0,1,2},{0,1,3},{0,2,3},{1,2,3}}]","Incidence only. No metric data."],
  ["Algebra · exact roots","Solve[x^2==2,x,Reals]","Real domain. No session definitions included."]
] as const;

// Only local recipes can supply expression text to this serializer.
export function atlasCommand(input:AtlasSurfaceReference){
  const doc=createAtlasSurfaceDocument(input);
  const {R,r}=input.parameters;
  if(input.surfaceId==="torus")return nativeTorusPlot(R,r).source;
  const {x,y,z}=doc.source.definition.expressions!;
  const axis=prepareNativeSurface(doc).axes;
  const format=(s:string)=>s.replace(/(cosh|sinh|sin|cos)\(([uv])\)/g,(_,name:string,v:string)=>name[0].toUpperCase()+name.slice(1)+"["+v+"]");
  const number=(x:number)=>x===2*Math.PI?"2 Pi":x===Math.PI/2?"Pi/2":x===-Math.PI/2?"-Pi/2":String(x);
  const body=[x,y,z].map(format).join(",");
  if(/\d[eE][+-]?\d/.test(body))throw Error("Scientific notation is not portable in this profile.");
  return "ParametricPlot3D[{"+body+"},"+axis.map(({min,max},i)=>"{"+(i?"v":"u")+","+number(min)+","+number(max)+"}").join(",")+"]";
}

export function surfaceProjection(doc:SurfaceDocument){
  if(doc.source.representation==="mesh-backed")return {loss:"Sampled mesh has no analytic source."};
  if(!normalizeSurfaceDocument(doc).ok)throw Error("Invalid surface identity or source.");
  const match=matchAtlasSurfaceDocument(doc);
  if(match.status==="matched"){
    const reference=match.reference;
    return {snapshot:atlasCommand(reference),reference,loss:reference.surfaceId==="cone"?
      "The open plot uses parameter-cross orientation. The Atlas cone has reversed normals.":
      "Open chart only. Periodic seam identification and display settings stay in the document."};
  }
  const settings=doc.metadata.analysisSettings;
  if(doc.source.definition.familyId==="native.command.surface"&&settings&&typeof settings==="object"&&"command" in settings&&typeof settings.command==="string"){
    const candidate=runSurfaceCommand(settings.command);
    if(typeof candidate==="object"&&"document" in candidate&&candidate.document.identity.structuralHash===doc.identity.structuralHash)
      return {snapshot:settings.command,loss:"Generic chart. No named preset inferred."};
  }
  return {loss:"No lossless command for this edited or imported source."};
}

export function previewRingEdit(doc:SurfaceDocument,text:string){
  if(text.length>1024)throw Error("Use at most 1024 characters.");
  const match=matchAtlasSurfaceDocument(doc);
  if(match.status!=="matched"||match.reference.surfaceId!=="torus")throw Error("Select an unchanged ring torus.");
  // Repeated radii and ordered axes must all agree. Never promote arbitrary charts by sampling.
  const parsed=parseSessionProgram(text);
  const source=parsed.tokens.map(t=>t.text).join("");
  const numbers=source.match(/^ParametricPlot3D\[\{\((\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?)Cos\[v\]\)/);
  if(!numbers)throw Error("Edit the two radii in the exported torus command.");
  const reference=createAtlasReference("torus",{R:Number(numbers[1]),r:Number(numbers[2])});
  if(parsed.normalized!==parseSessionProgram(atlasCommand(reference)).normalized)
    throw Error("Use consistent radii and preserve coordinates, order and domain.");
  const next=updateAtlasSurfaceDocument(doc,reference);
  return {target:{...doc.identity},source:text,reference,after:next.identity.structuralHash};
}

export function checkRingEdit(current:SurfaceDocument,review:ReturnType<typeof previewRingEdit>){
  if(structuralHash(current.identity)!==structuralHash(review.target))throw Error("Surface changed. Preview again.");
  const verified=previewRingEdit(current,review.source);
  if(structuralHash(verified)!==structuralHash(review))throw Error("Changed preview.");
  if(verified.after===current.identity.structuralHash)throw Error("No parameter changes.");
  return verified.reference;
}

export function surfaceReceipt(doc:SurfaceDocument,origin:"gallery"|"inspector"|"command"|"history"|"mesh",artifact?:string){
  const {snapshot,reference,loss}=surfaceProjection(doc);
  if(!snapshot)throw Error(loss);
  const p=reference?.parameters;
  const ring=reference?.surfaceId==="torus"&&p?{
    outerK:1/(p.r*(p.R+p.r)),innerK:-1/(p.r*(p.R-p.r)),area:4*Math.PI**2*p.R*p.r,volume:2*Math.PI**2*p.R*p.r**2
  }:null;
  const operation={handler:"native.surface/1",snapshot,domain:doc.source.domain,units:doc.source.units,orientation:doc.source.orientation,
    precision:"binary64",requested:"native",actual:"native"};
  const o=operation.orientation;
  const orientation=o&&typeof o==="object"&&"convention" in o&&"sign" in o?{convention:o.convention,sign:o.sign}:o;
  const body={version:1,origin,operation,source:doc.identity,parameters:doc.source.parameters,loss,ring,
    fingerprint:structuralHash({...operation,orientation,snapshot:parseSessionProgram(snapshot).normalized}),artifact:artifact??null,status:"projected"};
  return {...body,checksum:structuralHash(body)};
}

export function verifySurfaceReceipt(doc:SurfaceDocument,r:ReturnType<typeof surfaceReceipt>){
  return ["gallery","inspector","command","history","mesh"].includes(r.origin)&&
    structuralHash(surfaceReceipt(doc,r.origin,r.artifact??undefined))===structuralHash(r);
}

/** Compare four interior probes. Agreement here cannot establish symbolic identity. */
export function compareSurfaceLandmarks(doc:SurfaceDocument){
  const receipt=surfaceReceipt(doc,"inspector");
  const plot=runSurfaceCommand(receipt.operation.snapshot);
  if(typeof plot!=="object"||!("document" in plot))throw Error("Expected an analytic chart.");
  const original=prepareNativeSurface(doc),copy=prepareNativeSurface(plot.document);
  if(structuralHash(original.axes)!==structuralHash(copy.axes))throw Error("Parameter axes differ.");
  const reversed=doc.source.definition.familyId==="atlas.v1.cone";
  const samples=[.125,.375,.625,.875].map((t,i)=>{
    const [u,v]=original.axes;
    const uv=[u.min+t*(u.max-u.min),v.min+[.375,.875,.125,.625][i]*(v.max-v.min)] as const;
    const a=original.probe(uv),b=copy.probe(uv);
    if(!a.position||!b.position||a.area===null||b.area===null||a.K===null||b.K===null||a.H===null||b.H===null)
      throw Error("A regular landmark is unavailable.");
    const left=[...a.position,a.area,a.K,a.H],right=[...b.position,b.area,b.K,reversed?-b.H:b.H];
    const error=Math.max(...left.map((n,j)=>Math.abs(n-right[j])/Math.max(1,Math.abs(n),Math.abs(right[j]))));
    if(!Number.isFinite(error))throw Error("Nonfinite landmark.");
    return {uv,left,right,error};
  });
  const tolerance=1e-10;
  return {fingerprint:receipt.fingerprint,source:doc.identity,command:receipt.operation.snapshot,
    columns:["x","y","z","area element","K","aligned H"],reversed,samples,tolerance,
    status:samples.every(s=>s.error<=tolerance)?"matched":"different"};
}
