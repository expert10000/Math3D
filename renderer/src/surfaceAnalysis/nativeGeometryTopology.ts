import {analyzeMathematicalSurfaceTopology,matchAtlasSurfaceDocument,normalizeSurfaceDocument,structuralHash,
  type MathematicalSurfaceTopology,type ScientificControl,type SurfaceDocument} from "@math3d/core";
import {nativeStudyMeshMatches,type NativeGeometryStudy,type NativeGeometryLevel} from "./nativeGeometryStudy";

export type NativeTopologyMode="open-chart"|"atlas-periodic";
export type NativeGeometryTopologyEvidence=Readonly<{
  schemaVersion:1;operation:"surface.native-topology.v1";source:SurfaceDocument["identity"];studyHash:string;
  meshChecksum:string|null;side:NativeGeometryLevel;mode:NativeTopologyMode;
  status:MathematicalSurfaceTopology["status"];reason:string;
  identifiedAxes:readonly ("u"|"v")[];identifiedVertices:number;maximumSeamGap:number|null;
  topology:MathematicalSurfaceTopology|null;
}>;

/** Read-only quotient of a verified D07 artifact. Only atlas recipe seams are identified;
 * no guessed proximity welding or change to the original mesh/provenance.
 */
export function analyzeNativeGeometryTopology(study:NativeGeometryStudy,source:SurfaceDocument,side:NativeGeometryLevel,
  mode:NativeTopologyMode="open-chart",control:ScientificControl={}):NativeGeometryTopologyEvidence{
  const level=study.report.levels.find(l=>l.side===side),mesh=study.artifacts.find(a=>a.side===side)?.mesh;
  let identifiedAxes:("u"|"v")[]=[],identifiedVertices=0,maximumSeamGap:number|null=null;
  const finish=(status:NativeGeometryTopologyEvidence["status"],reason:string,topology:MathematicalSurfaceTopology|null=null):NativeGeometryTopologyEvidence=>({
    schemaVersion:1,operation:"surface.native-topology.v1",source:source.identity,studyHash:study.reportHash,
    meshChecksum:level?.meshChecksum??null,side,mode,status,reason,identifiedAxes,identifiedVertices,maximumSeamGap,topology
  });
  const halted=()=>control.signal?.aborted||control.shouldCancel?.()?"cancelled":
    control.deadlineMs!==undefined&&Date.now()>control.deadlineMs?"limit":null;
  if(mode!=="open-chart"&&mode!=="atlas-periodic")return finish("invalid","invalid-topology-mode");
  const stopped=halted();if(stopped)return finish(stopped,"interrupted");
  if(!normalizeSurfaceDocument(source).ok||!level||!mesh||!level.meshChecksum||!nativeStudyMeshMatches(study,source,side,level.meshChecksum))return finish("invalid","unverified-study-generation");
  const open=()=>analyzeMathematicalSurfaceTopology(mesh,control);
  if(mode==="open-chart"){const t=open();return finish(t.status,t.reason,t);}
  const atlas=matchAtlasSurfaceDocument(source);
  if(atlas.status!=="matched")return finish("unsupported","periodic-identification-requires-unchanged-atlas-recipe");
  const id=atlas.reference.surfaceId;
  if(id==="sphere"||id==="cone")return finish("unsupported","singular-chart-boundaries-require-separate-pole-or-apex-policy");
  const u=["torus","cylinder","catenoid"].includes(id),v=id==="torus";
  if(!u&&!v){const t=open();return finish(t.status,t.reason,t);}
  const N=side*side;
  if(mesh.positions.length!==3*N||level.cells.length!==N||mesh.vertexToCell.length!==N||level.vertexToCell.length!==N||
    mesh.indices.length!==6*(side-1)**2||mesh.vertexToCell.some((cell,i)=>cell!==i||level.vertexToCell[i]!==i||level.cells[i]?.vertexIndex!==i)||
    level.cells.some(c=>c.nativeK===null||c.nativeH===null))return finish("unsupported","incomplete-regular-chart");
  // Check original chart winding/index correspondence before identifying its declared opposite edges.
  let index=0;
  for(let i=0;i<side-1;i++)for(let j=0;j<side-1;j++){
    const a=i*side+j,b=a+side,c=a+1,d=b+1;
    for(const k of [a,b,d,a,d,c])if(mesh.indices[index++]!==k)return finish("invalid","chart-connectivity-mismatch");
  }
  const span=Math.hypot(...[0,1,2].map(d=>{
    const values=Array.from({length:N},(_,i)=>mesh.positions[i*3+d]!);return Math.max(...values)-Math.min(...values);
  }));
  if(!Number.isFinite(span)||span<=0)return finish("invalid","invalid-chart-scale");
  const positions:number[]=[],map=new Uint32Array(N),representatives=new Map<number,number>();
  let maxGap=0;
  for(let i=0;i<side;i++)for(let j=0;j<side;j++){
    const stopped=halted();if(stopped)return finish(stopped,"interrupted");
    const cell=i*side+j,rep=(u&&i===side-1?0:i)*side+(v&&j===side-1?0:j);
    const gap=Math.hypot(...[0,1,2].map(d=>mesh.positions[cell*3+d]!-mesh.positions[rep*3+d]!));
    maxGap=Math.max(maxGap,gap);
    // Endpoint agreement is necessary, not sufficient: the allowlisted formula is the seam authority.
    if(gap>span*1e-6)return finish("invalid","atlas-seam-endpoints-disagree");
    let r=representatives.get(rep);if(r===undefined){r=positions.length/3;representatives.set(rep,r);
      positions.push(mesh.positions[rep*3]!,mesh.positions[rep*3+1]!,mesh.positions[rep*3+2]!);}
    map[cell]=r;
  }
  identifiedAxes=[...(u?["u" as const]:[]),...(v?["v" as const]:[])];
  identifiedVertices=N-positions.length/3;maximumSeamGap=maxGap;
  const t=analyzeMathematicalSurfaceTopology({positions,indices:Uint32Array.from(mesh.indices,k=>map[k]!)},control);
  return finish(t.status,t.reason,t);
}
export const nativeTopologyEvidenceHash=(evidence:NativeGeometryTopologyEvidence)=>structuralHash(evidence);
