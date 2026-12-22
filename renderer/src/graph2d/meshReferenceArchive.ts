import { meshReferenceRequest,compareMeshReference,validateMeshReference,providerNames,nativeMeshConvergence,type MeshReferenceReceipt,type MeshReferenceProvider } from "../../../packages/core/src/closedMeshReference";
import {sha256Checksum} from "../../../packages/core/src/documentIdentity";
import type {SliceMesh} from "../../../packages/core/src/planeSlice";
import {saveClosedMesh,replayClosedMesh,maxClosedArchiveBytes,type ClosedMeshView} from "./closedMeshArchive";
import {profileMetrics,type ProfileMetric} from "./profileMetrics";
import type {ReferenceMode} from "./meshReferenceSeries";
export type ReferenceState={receipts:Partial<Record<MeshReferenceProvider,MeshReferenceReceipt>>;provider:MeshReferenceProvider;metric:ProfileMetric;mode:ReferenceMode;convergence?:ReturnType<typeof nativeMeshConvergence>};
const method="math3d.closed-mesh-comparison/1";
const platformEvidence={windowsInstalled:"unverified",androidInstalled:"unverified",externalEngineExecution:"unverified"};
const checksum=(raw:string)=>sha256Checksum(new TextEncoder().encode(raw));
function checked(view:ClosedMeshView,state:ReferenceState){
  if(!state||!providerNames.includes(state.provider)||!Object.hasOwn(profileMetrics,state.metric)||!["native","reference","residual"].includes(state.mode)||!state.receipts||typeof state.receipts!=="object"||Array.isArray(state.receipts)||Object.keys(state.receipts).some(p=>!providerNames.includes(p as MeshReferenceProvider)))throw Error("Invalid comparison selection");
  const request=meshReferenceRequest(view.mesh,view.report),receipts:ReferenceState["receipts"]={},summaries:Record<string,unknown>={};
  for(const provider of providerNames){
    if(!Object.hasOwn(state.receipts,provider))continue;
    const r=validateMeshReference(state.receipts[provider],request);
    if(r.provider!==provider)throw Error("Receipt provider key mismatch");
    receipts[provider]=r;
    const c=compareMeshReference(view.report,request,r);
    summaries[provider]={counts:c.counts,signedVolume:c.signedVolume,sliceVolume:c.sliceVolume,rows:c.rows};
  }
  return {state:{receipts,provider:state.provider,metric:state.metric,mode:state.mode,...(state.convergence?{convergence:state.convergence}:{})},summaries};
}
export function saveMeshReferenceArchive(view:ClosedMeshView,state:ReferenceState){
  const payload={method,closedMesh:saveClosedMesh(view),...checked(view,state),platformEvidence};
  const raw=JSON.stringify(payload);
  const archive=JSON.stringify({payload,checksum:checksum(raw)});
  if(new TextEncoder().encode(archive).length>maxClosedArchiveBytes)throw Error("Oversized comparison archive");
  return archive;
}
export function replayMeshReferenceArchive(raw:string,locked?:SliceMesh){
  if(typeof raw!=="string"||raw.length>maxClosedArchiveBytes)throw Error("Oversized comparison archive");
  const a=JSON.parse(raw);
  if(a?.payload?.method!==method||a.checksum!==checksum(JSON.stringify(a.payload)))throw Error("Comparison archive identity or checksum failed");
  const payload=a.payload;
  if(JSON.stringify(payload.platformEvidence)!==JSON.stringify(platformEvidence))throw Error("Unverified platform provenance must be retained");
  const view=replayClosedMesh(payload.closedMesh,locked);
  const validated=checked(view,payload.state);
  if(JSON.stringify(validated.summaries)!==JSON.stringify(payload.summaries))throw Error("Saved comparison differs from recomputed results");
  if(validated.state.convergence!==undefined){
    const c=nativeMeshConvergence(view.mesh,view.report.normal);
    if(JSON.stringify(c)!==JSON.stringify(validated.state.convergence))throw Error("Saved convergence differs from recomputed results");
    validated.state.convergence=c;
  }
  return {...view,reference:validated.state};
}
