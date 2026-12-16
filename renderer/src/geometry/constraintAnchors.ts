import { Euler, Quaternion, Vector3 } from "three";
import { GEOMETRY_OBJECT_REGISTRY, type GeometryObject } from "./proceduralObjects";
import { buildSurfaceMeshFromGeometry } from "../mesh/surfaceMesh";
import { vertex, face, type Mesh } from "./dimensionMesh";
import { topology } from "./liveDimensions";

export type ConstraintAnchor={kind:"vertex"|"edge"|"face";indices:number[];topology:string;objectType:GeometryObject["type"]};
export type LocalMeshLookup=(id:string)=>Mesh;
export const DEG=Math.PI/180;
export const vector=({x,y,z}:{x:number;y:number;z:number})=>new Vector3(x,y,z);
export const rotationOf=(o:GeometryObject)=>new Quaternion().setFromEuler(new Euler(
  o.transform.rotation.x*DEG,o.transform.rotation.y*DEG,o.transform.rotation.z*DEG,"XYZ"));
export const transformPoint=(o:GeometryObject,p:Vector3)=>p.clone().multiply(vector(o.transform.scale)).applyQuaternion(rotationOf(o)).add(vector(o.transform.position));
export function localConstraintMeshes(objects:GeometryObject[]):LocalMeshLookup {
  const byId=new Map(objects.map(o=>[o.id,o])), cache=new Map<string,Mesh>();
  return id=>{
    const existing=cache.get(id);if(existing)return existing;
    const o=byId.get(id);if(!o)throw Error("Missing geometry "+id);
    const geometry=GEOMETRY_OBJECT_REGISTRY[o.type].build(o.params);
    try {
      const m=buildSurfaceMeshFromGeometry(geometry,o.name,{kind:"proceduralObjects"},{mergeVertices:false});
      cache.set(id,m);return m;
    }finally{geometry.dispose();}
  };
}
export function validConstraintAnchor(value:unknown):value is ConstraintAnchor {
  const a=value as ConstraintAnchor;
  return !!a&&["vertex","edge","face"].includes(a.kind)&&Array.isArray(a.indices)&&
    a.indices.length===(a.kind==="edge"?2:1)&&a.indices.every(i=>Number.isSafeInteger(i)&&i>=0)&&
    (a.kind!=="edge"||a.indices[0]!==a.indices[1])&&typeof a.topology==="string"&&
    Object.hasOwn(GEOMETRY_OBJECT_REGISTRY,a.objectType);
}
export function createConstraintAnchor(object:GeometryObject,kind:ConstraintAnchor["kind"],indices:number[],mesh:Mesh):ConstraintAnchor {
  const a={kind,indices:[...indices],topology:topology(mesh),objectType:object.type};
  if(!validConstraintAnchor(a))throw Error("Invalid subentity.");
  if(kind==="face")face(mesh,indices[0]);else indices.forEach(i=>vertex(mesh,i));
  return a;
}
const hashes=new WeakMap<Mesh,string>();
export type AnchorGeometry={point:Vector3;direction:Vector3;normal:Vector3;length?:number;outline:Vector3[]};
export function resolveAnchor(o:GeometryObject,a:ConstraintAnchor|undefined,mesh:LocalMeshLookup):AnchorGeometry {
  if(!a){
    const q=rotationOf(o),plane=new Quaternion().setFromEuler(new Euler(
      o.type==="plane"&&o.params.axis==="xz"?-Math.PI/2:0,
      o.type==="plane"&&o.params.axis==="yz"?Math.PI/2:0,0));
    return {point:vector(o.transform.position),direction:new Vector3(1,0,0).applyQuaternion(q),
      normal:new Vector3(0,0,1).applyQuaternion(plane).applyQuaternion(q),outline:[]};
  }
  const m=mesh(o.id);
  if(!hashes.has(m))hashes.set(m,topology(m));
  if(a.objectType!==o.type||a.topology!==hashes.get(m))throw Error("Subentity topology changed. Repick the reference.");
  const points=(a.kind==="face"?face(m,a.indices[0]):a.indices.map(i=>vertex(m,i))).map(p=>transformPoint(o,p));
  const result={point:points[0].clone(),direction:new Vector3(),normal:new Vector3(),outline:points};
  if(a.kind==="vertex")return result;
  const edge=points[1].clone().sub(points[0]);
  if(edge.lengthSq()<1e-24)throw Error("Degenerate edge.");
  if(a.kind==="edge")return {...result,direction:edge.clone().normalize(),length:edge.length()};
  const normal=edge.cross(points[2].clone().sub(points[0]));
  if(normal.lengthSq()<1e-24)throw Error("Degenerate face.");
  return {...result,normal:normal.normalize(),outline:[...points,points[0]]};
}
