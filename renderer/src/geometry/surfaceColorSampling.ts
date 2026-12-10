import {Matrix3,Vector3} from "three";
import {geometryObjectWorldMatrix} from "./constructionAnalysisSource";
import {geometryReportObjectSurface} from "./reportSurfaceSource";
import type {GeometryObject} from "./proceduralObjects";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
export type UV=[number,number];

/** Scene transforms store degrees. Build the inverse once per field, not once per vertex. */
export function surfaceColorSampler(object:GeometryObject|null,revision=0){
  const definition=geometryReportObjectSurface(object,revision),matrix=object?geometryObjectWorldMatrix(object):null;
  const inverse=matrix?.clone().invert(),normalMatrix=matrix?new Matrix3().getNormalMatrix(matrix):null;
  const coordinates=(point:Vector3,index?:number):UV|null=>{
    if(!object||!definition||!inverse)return null;
    const p=point.clone().applyMatrix4(inverse);let uv:UV|null=null;
    if(object.type==="sphere")uv=[Math.atan2(p.y,p.x),Math.atan2(Math.hypot(p.x,p.y),p.z)];
    else if(object.type==="cylinder")uv=[Math.atan2(-p.z,p.x),p.y];
    else if(object.type==="torus")uv=[(Math.atan2(p.y,p.x)+2*Math.PI)%(2*Math.PI),Math.atan2(p.z,Math.hypot(p.x,p.y)-Number(object.params.radius??1))];
    else if(object.type==="plane"){const axis=String(object.params.axis??"xy");uv=axis==="xz"?[p.x,-p.z]:axis==="yz"?[-p.z,p.y]:[p.x,p.y];}
    else if(object.type==="constructed"&&index!==undefined){
      const s=Math.max(8,Math.round(Number(object.params.segments??48)));
      if(object.params.constructionKind==="surface-sweep"){const r=Math.max(3,Math.round(Number(object.params.radialSegments??7)));uv=[Math.floor(index/(r+1))/s,(index%(r+1))/r];}
      else uv=[(index%(s+1))/s,Math.floor(index/(s+1))/Math.max(8,Math.round(s/2))];
    }
    if(!uv||!uv.every(Number.isFinite))return null;
    for(const i of [0,1] as const){const d=i===0?definition.domain.u:definition.domain.v;
      if(d.periodic)uv[i]=d.min+((uv[i]-d.min)%(d.max-d.min)+(d.max-d.min))%(d.max-d.min);}
    return uv;
  };
  const normal=(p:Vector3,uv:UV|null):Vector3|null=>{
    if(!object||!definition||!uv)return null;
    // The radial gradient is regular at a sphere's chart poles, including ellipsoids.
    if(object.type==="sphere"&&inverse&&normalMatrix)return p.clone().applyMatrix4(inverse).applyMatrix3(normalMatrix).normalize();
    const n=new Vector3(...definition.derivativeU(...uv)).cross(new Vector3(...definition.derivativeV(...uv))).multiplyScalar(definition.orientation.sign);
    return n.lengthSq()>1e-24&&n.toArray().every(Number.isFinite)?n.normalize():null;
  };
  return{definition,coordinates,normal};
}

export function displayVertexNormals(mesh:SurfaceMeshData,indices:number[]){
  const normals=Array.from({length:mesh.positions.length/3},()=>new Vector3());
  for(let t=0;t+2<indices.length;t+=3){const [a,b,c]=indices.slice(t,t+3),pa=new Vector3().fromArray(mesh.positions,a*3),pb=new Vector3().fromArray(mesh.positions,b*3),pc=new Vector3().fromArray(mesh.positions,c*3);
    const n=pb.sub(pa).cross(pc.sub(pa));if(n.toArray().every(Number.isFinite))for(const i of [a,b,c])normals[i].add(n);}
  return normals.map((n,i)=>{if(mesh.normals){const supplied=new Vector3().fromArray(mesh.normals,i*3);if(supplied.lengthSq()>1e-24&&supplied.toArray().every(Number.isFinite))return supplied.normalize();}return n.normalize();});
}
