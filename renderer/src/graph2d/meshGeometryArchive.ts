import {diagnoseMeshGeometry,geometryClasses,geometryMethod,type MeshGeometryReport} from "../../../packages/core/src/meshGeometry";
import {closedMeshBytes} from "../../../packages/core/src/closedMeshReference";
import {sha256Checksum} from "../../../packages/core/src/documentIdentity";
import type {SliceMesh} from "../../../packages/core/src/planeSlice";
import {saveClosedMesh,replayClosedMesh,maxClosedArchiveBytes,type ClosedMeshView} from "./closedMeshArchive";
import type {GeometryFilter} from "./meshGeometrySeries";
import type {GeometryPlane} from "../components/GeometryPairPreview";
export type GeometryState={report:MeshGeometryReport;selected:string;plane:GeometryPlane;filter:GeometryFilter;component:number|null};
const method="math3d.mesh-geometric-diagnostics/1";
const evidence={scope:"bounded nonadjacent binary64 diagnostic",windowsInstalled:"unverified",androidInstalled:"unverified",externalEngineExecution:"unverified"};
const checksum=(raw:string)=>sha256Checksum(new TextEncoder().encode(raw));
function checked(view:ClosedMeshView,state:GeometryState,report=state?.report):GeometryState{
  if(!state||!report||report.method!==geometryMethod||report.meshChecksum!==sha256Checksum(closedMeshBytes(view.mesh)))throw Error("Geometry report does not describe the exact mesh");
  if(!["xy","xz","yz"].includes(state.plane)||!(state.filter==="all"||geometryClasses.includes(state.filter))||
    !(state.component===null||Number.isSafeInteger(state.component)&&state.component>=0&&state.component<report.components.length)||
    typeof state.selected!=="string"||(report.issues.length?!report.issues.some(i=>i.id===state.selected):state.selected!==""))throw Error("Invalid geometric diagnostic selection");
  return {report,selected:state.selected,plane:state.plane,filter:state.filter,component:state.component};
}
export function saveMeshGeometryArchive(view:ClosedMeshView,state:GeometryState){
  const payload={method,closedMesh:saveClosedMesh(view),geometry:checked(view,state),evidence};
  const archive=JSON.stringify({payload,checksum:checksum(JSON.stringify(payload))});
  if(new TextEncoder().encode(archive).length>maxClosedArchiveBytes)throw Error("Oversized geometric diagnostic archive");
  return archive;
}
export function replayMeshGeometryArchive(raw:string,locked?:SliceMesh){
  if(typeof raw!=="string"||new TextEncoder().encode(raw).length>maxClosedArchiveBytes)throw Error("Oversized geometric diagnostic archive");
  const a=JSON.parse(raw);
  if(a?.payload?.method!==method||a.checksum!==checksum(JSON.stringify(a.payload)))throw Error("Geometric archive identity or checksum failed");
  const p=a.payload;
  if(JSON.stringify(p.evidence)!==JSON.stringify(evidence))throw Error("Unverified platform provenance must be retained");
  const view=replayClosedMesh(p.closedMesh,locked);
  const report=diagnoseMeshGeometry(view.mesh,p.geometry?.report?.budget);
  if(JSON.stringify(report)!==JSON.stringify(p.geometry?.report))throw Error("Geometric findings differ from recomputed results");
  return {...view,geometry:checked(view,p.geometry,report)};
}
