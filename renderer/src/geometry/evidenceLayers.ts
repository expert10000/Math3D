import {Vector3} from "three";
import type {GeometryObject} from "./proceduralObjects";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {computeMeshDifferentialGeometry,describeMeshCurvatureWarnings} from "../mesh/meshDifferentialGeometry";
import {evaluateExactSurfacePoint} from "./exactSurfaceAnalysis";
import {geometryReportObjectSurface} from "./reportSurfaceSource";
import {geometryObjectWorldMatrix} from "./constructionAnalysisSource";
import {geometryBoxPlanarSource} from "./boxPlanarSource";

export type EvidenceQuantity="K"|"H"|"k1"|"k2"|"quality";
export type EvidenceQuality="valid"|"uncertain"|"boundary"|"sharp"|"unsupported";
export type GeometryEvidenceField={sourceId:string;sourceRevision:number;method:string;basis:string;fingerprint:string;
  positions:number[];indices:number[];K:(number|null)[];H:(number|null)[];k1:(number|null)[];k2:(number|null)[];
  normals:number[];d1:number[];d2:number[];directionValid:number[];quality:EvidenceQuality[];warnings:number[];
  coverage:Record<EvidenceQuality,number>;notes:string[]};
export type EvidenceLayerSettings={enabled:boolean;sourceId:string|null;quantity:EvidenceQuantity;directions:boolean;rangeMode:"auto"|"symmetric"|"manual";min:number;max:number};
export const DEFAULT_EVIDENCE_LAYER:EvidenceLayerSettings={enabled:false,sourceId:null,quantity:"K",directions:false,rangeMode:"symmetric",min:-1,max:1};
export const EVIDENCE_QUALITY_COLORS:Record<EvidenceQuality,string>={valid:"#38b99a",uncertain:"#e9b94e",boundary:"#3388e6",sharp:"#db694a",unsupported:"#788394"};
export const geometryEvidenceFingerprint=(mesh:SurfaceMeshData)=>{
  let hash=2166136261;const update=(n:number)=>{const s=String(n);for(let i=0;i<s.length;i++)hash=Math.imul(hash^s.charCodeAt(i),16777619);};
  for(const n of mesh.positions)update(n);for(const n of mesh.indices??[])update(n);
  return `${mesh.positions.length}:${mesh.indices?.length??0}:${hash>>>0}`;
};

function surfaceCoordinates(object:GeometryObject,index:number,world:Vector3):[number,number]|null{
  const local=world.clone().applyMatrix4(geometryObjectWorldMatrix(object).invert());
  if(object.type==="sphere")return[Math.atan2(local.y,local.x),Math.acos(Math.max(-1,Math.min(1,local.z/Number(object.params.radius??1))))];
  if(object.type==="torus")return[Math.atan2(local.y,local.x),Math.atan2(local.z,Math.hypot(local.x,local.y)-Number(object.params.radius??1))];
  if(object.type==="cylinder")return[Math.atan2(-local.z,local.x),local.y];
  if(object.type==="plane"){const axis=String(object.params.axis??"xy");return axis==="xz"?[local.x,-local.z]:axis==="yz"?[-local.z,local.y]:[local.x,local.y];}
  if(object.type==="constructed"){
    const segments=Math.max(8,Math.round(Number(object.params.segments??48)));
    if(object.params.constructionKind==="surface-sweep"){const radial=Math.max(3,Math.round(Number(object.params.radialSegments??7)));return[Math.floor(index/(radial+1))/segments,(index%(radial+1))/radial];}
    return[(index%(segments+1))/segments,Math.floor(index/(segments+1))/Math.max(8,Math.round(segments/2))];
  }
  return null;
}

/** Masks use welded position identities only for topology classification; field values retain display vertex identities. */
export function computeGeometryEvidenceField(input:{sourceId:string;sourceRevision:number;mesh:SurfaceMeshData;object:GeometryObject|null;basis:"object"|"mesh"}):GeometryEvidenceField{
  const {mesh,object}=input,n=Math.floor(mesh.positions.length/3);
  if(n>150000)throw new Error("Evidence layer exceeds 150,000 display vertices. Use a smaller tessellation or Mesh diagnostics.");
  if(!n)throw new Error("Evidence field needs a nonempty display mesh.");
  const definition=input.basis==="object"?geometryReportObjectSurface(object,input.sourceRevision):null;
  const boxSource=input.basis==="object"?geometryBoxPlanarSource(object):null;
  const differential=definition||boxSource?null:computeMeshDifferentialGeometry(mesh);
  const indices=mesh.indices?Array.from(mesh.indices):Array.from({length:n},(_,i)=>i);
  const field:GeometryEvidenceField={sourceId:input.sourceId,sourceRevision:input.sourceRevision,fingerprint:geometryEvidenceFingerprint(mesh),
    method:boxSource?"piecewise-planar-source":definition?(definition.capabilities.second==="exact"?"exact-source-chart":"source-chart-finite-differences"):"display-mesh-angle-defect-cotan",
    basis:boxSource?`${object!.name} · exact planar face interiors`:definition?`${object!.name} · ${definition.capabilities.second==="exact"?"exact source derivatives":"sampled source derivatives"}`:"Discrete display Mesh",
    positions:Array.from(mesh.positions),indices,K:[],H:[],k1:[],k2:[],normals:[],d1:[],d2:[],directionValid:[],quality:[],warnings:[],
    coverage:{valid:0,uncertain:0,boundary:0,sharp:0,unsupported:0},notes:definition?["Values use the object's actual definition and world transform."]:["Discrete estimates depend on mesh resolution and topology."]};
  const min=new Vector3(Infinity,Infinity,Infinity),max=new Vector3(-Infinity,-Infinity,-Infinity);
  for(let i=0;i<n;i++){const p=new Vector3().fromArray(mesh.positions,i*3);min.min(p);max.max(p);}
  const tolerance=Math.max(1e-7,max.distanceTo(min)*1e-6);
  const positionKeys=Array.from({length:n},(_,i)=>[0,1,2].map(a=>Math.round(mesh.positions[i*3+a]/tolerance)).join(","));
  const edges=new Map<string,{vertices:number[];normals:Vector3[]}>();
  for(let i=0;i+2<indices.length;i+=3){const ids=indices.slice(i,i+3),p=ids.map(id=>new Vector3().fromArray(mesh.positions,id*3));
    const normal=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize();
    for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3];if(positionKeys[a]===positionKeys[b])continue;
      const key=[positionKeys[a],positionKeys[b]].sort().join("|");const entry=edges.get(key)??{vertices:[],normals:[]};entry.vertices.push(a,b);entry.normals.push(normal);edges.set(key,entry);}}
  const boundary=new Set<string>(),sharp=new Set<string>(),uncertain=new Set<string>();
  for(const entry of edges.values()){
    const target=entry.normals.length===1?boundary:entry.normals.length>2?uncertain:entry.normals[0].dot(entry.normals[1])<Math.cos(Math.PI/4)?sharp:null;
    if(target)for(const id of entry.vertices)target.add(positionKeys[id]);
  }
  for(let i=0;i<n;i++){
    let K:number|null=null,H:number|null=null,k1:number|null=null,k2:number|null=null,normal=[0,0,1],d1=[0,0,0],d2=[0,0,0],direction=false;
    let quality:EvidenceQuality="unsupported";
    if(definition&&object){const point=new Vector3().fromArray(mesh.positions,i*3),uv=surfaceCoordinates(object,i,point);
      if(uv)for(const axis of [0,1] as const){const domain=axis===0?definition.domain.u:definition.domain.v;if(domain.periodic)uv[axis]=domain.min+((uv[axis]-domain.min)%(domain.max-domain.min)+(domain.max-domain.min))%(domain.max-domain.min);}
      if(uv&&uv.every(Number.isFinite)&&new Vector3(...definition.evaluate(...uv)).distanceTo(point)<=tolerance*8){
        // Numerical stencils and singular chart poles do not produce qualified point values.
        const numerical=definition.capabilities.second!=="exact";
        const edge=numerical&&uv.some(value=>value<.0002||value>.9998);
        if(!edge){const result=evaluateExactSurfacePoint({definition,u:uv[0],v:uv[1],normalCurvatureAngle:0,tolerance:1e-9});
          if(!result.degenerate){K=result.gaussianCurvature;H=result.meanCurvature;k1=result.principalCurvatures.k1;k2=result.principalCurvatures.k2;
            normal=Array.from(result.normal??[0,0,1]);d1=Array.from(result.principalDirections.d1??[0,0,0]);d2=Array.from(result.principalDirections.d2??[0,0,0]);
            direction=result.classification!=="umbilic"&&!!result.principalDirections.d1;quality=numerical?"uncertain":"valid";}}
      }
    }else if(boxSource){
      const sample=boxSource(new Vector3().fromArray(mesh.positions,i*3));
      if(sample){normal=sample.normal;if(sample.interior){K=H=k1=k2=0;quality="valid";}else quality="sharp";}
    }else if(differential?.validMask[i]){
      K=differential.K[i];H=differential.H[i];k1=differential.k1[i];k2=differential.k2[i];normal=Array.from(differential.normals.slice(i*3,i*3+3));d1=Array.from(differential.d1.slice(i*3,i*3+3));d2=Array.from(differential.d2.slice(i*3,i*3+3));direction=!!differential.directionValidMask[i];quality=differential.warningMask[i]?"uncertain":"valid";
    }
    quality=boundary.has(positionKeys[i])?"boundary":sharp.has(positionKeys[i])?
      definition&&K!==null&&object?.type!=="cylinder"?"uncertain":"sharp":uncertain.has(positionKeys[i])?"uncertain":quality;
    if(quality==="sharp"||quality==="boundary"||quality==="unsupported"){K=H=k1=k2=null;direction=false;}
    field.K.push(Number.isFinite(K)?K:null);field.H.push(Number.isFinite(H)?H:null);field.k1.push(Number.isFinite(k1)?k1:null);field.k2.push(Number.isFinite(k2)?k2:null);
    field.normals.push(...normal);field.d1.push(...d1);field.d2.push(...d2);field.directionValid.push(direction?1:0);field.quality.push(quality);field.warnings.push(differential?.warningMask[i]??0);field.coverage[quality]++;
  }
  if(definition?.capabilities.second!=="exact"&&definition)field.notes.push("Construction derivatives use finite differences of the display source; uncertain values are estimates.");
  if(boxSource)field.notes.push("Box face interiors are planar: K = H = k1 = k2 = 0. Sharp edges and corners have no smooth pointwise curvature. Refine tessellation to expose face-interior display samples; principal directions on flat faces are not unique.");
  field.notes.push("Boundary and sharp-edge point values are withheld. Umbilic directions are undefined. Picking reports the nearest display vertex, not an interpolated point value.");
  return field;
}

export function geometryEvidenceProbe(field:GeometryEvidenceField,index:number){
  if(!Number.isInteger(index)||index<0||index>=field.quality.length)return null;
  const quality=field.quality[index];return{index,position:field.positions.slice(index*3,index*3+3),quality,K:field.K[index],H:field.H[index],k1:field.k1[index],k2:field.k2[index],method:field.method,
    reason:quality==="unsupported"?"No supported chart or reliable Mesh neighborhood at this vertex.":quality==="boundary"?"Boundary vertex: pointwise curvature withheld.":quality==="sharp"?"Sharp edge: smooth surface curvature is undefined here.":quality==="uncertain"?"Sampled derivatives or uncertain Mesh fit; use as an estimate.":"Qualified source value.",
    warnings:describeMeshCurvatureWarnings(field.warnings[index])};
}
