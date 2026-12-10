import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { GeometryObject } from "./proceduralObjects";
import {geometryConstructionSurface} from "./constructionAnalysisSource";
import { getGeometryExactSurfacePreset, type GeometryAnalyticSurfaceDefinition, type GeometryIntrinsicPrimitive, type ExactSurfaceVec3 } from "./exactSurfaceAnalysis";

/** Exact primitive chart in world coordinates, including nonuniform scale. Caps and sharp edges are excluded. */
export function geometryReportObjectSurface(object: GeometryObject | null, revision = 0): GeometryAnalyticSurfaceDefinition | null {
  if(object?.type==="constructed"){const definition=geometryConstructionSurface(object);return definition?{...definition,revision}:null;}
  if (!object || !["plane", "sphere", "cylinder", "torus"].includes(object.type)) return null;
  const p = object.params;
  const number = (key: string, fallback: number) => Number(p[key] ?? fallback);
  const radius = number("radius", 1), tube = number("tube", .35);
  if(!Object.values(p).filter(value=>typeof value==="number").every(Number.isFinite))return null;
  if ((object.type==="sphere"&&(!Number.isFinite(radius)||radius<=0))||(object.type==="torus"&&(!Number.isFinite(radius)||!Number.isFinite(tube)||radius<=tube||tube<=0)))return null;
  if (object.type === "cylinder" && (!Number.isFinite(number("radiusTop",1)) || number("radiusTop", 1) !== number("radiusBottom", 1) || number("radiusTop", 1) <= 0)) return null;
  if (object.type === "plane" && (![number("width",2),number("height",2)].every(value=>Number.isFinite(value)&&value>0))) return null;
  if (object.type === "cylinder" && (!Number.isFinite(number("height",2)) || number("height",2)<=0)) return null;
  const arc=number("arc",Math.PI*2);
  if(object.type==="torus"&&(!Number.isFinite(arc)||arc<=0||arc>Math.PI*2))return null;
  const base = getGeometryExactSurfacePreset(object.type);
  const t = object.transform;
  if (![...Object.values(t.position),...Object.values(t.rotation)].every(Number.isFinite)) return null;
  if (![t.scale.x, t.scale.y, t.scale.z].every(value => Number.isFinite(value) && Math.abs(value) > 1e-10)) return null;
  const matrix = new Matrix4().compose(new Vector3(t.position.x, t.position.y, t.position.z),
    new Quaternion().setFromEuler(new Euler(t.rotation.x*Math.PI/180, t.rotation.y*Math.PI/180, t.rotation.z*Math.PI/180)), new Vector3(t.scale.x, t.scale.y, t.scale.z));
  const local = (v: ExactSurfaceVec3): Vector3 => {
    if (object.type === "sphere") return new Vector3(v[0] * radius, v[1] * radius, v[2] * radius);
    if (object.type === "cylinder") return new Vector3(v[0] * number("radiusTop", 1), v[2], -v[1] * number("radiusTop", 1));
    if (object.type === "plane") {
      const axis = String(p.axis ?? "xy");
      return axis === "xz" ? new Vector3(v[0], 0, -v[1]) : axis === "yz" ? new Vector3(0, v[1], -v[0]) : new Vector3(...v);
    }
    return new Vector3(...v);
  };
  const torus: GeometryAnalyticSurfaceDefinition = object.type !== "torus" ? base : {
    ...base,
    evaluate: (u,v) => [(radius+tube*Math.cos(v))*Math.cos(u), (radius+tube*Math.cos(v))*Math.sin(u), tube*Math.sin(v)],
    derivativeU: (u,v) => [-(radius+tube*Math.cos(v))*Math.sin(u), (radius+tube*Math.cos(v))*Math.cos(u), 0],
    derivativeV: (u,v) => [-tube*Math.sin(v)*Math.cos(u), -tube*Math.sin(v)*Math.sin(u), tube*Math.cos(v)],
    derivativeUU: (u,v) => [-(radius+tube*Math.cos(v))*Math.cos(u), -(radius+tube*Math.cos(v))*Math.sin(u), 0],
    derivativeUV: (u,v) => [tube*Math.sin(v)*Math.sin(u), -tube*Math.sin(v)*Math.cos(u), 0],
    derivativeVV: (u,v) => [-tube*Math.cos(v)*Math.cos(u), -tube*Math.cos(v)*Math.sin(u), -tube*Math.sin(v)],
  };
  const transform = (fn: (u:number,v:number)=>ExactSurfaceVec3, point: boolean) => (u:number,v:number): ExactSurfaceVec3 => {
    const vector = local(fn(u,v));
    if (point) vector.applyMatrix4(matrix);
    else { const e=matrix.elements; const {x,y,z}=vector; vector.set(e[0]*x+e[4]*y+e[8]*z,e[1]*x+e[5]*y+e[9]*z,e[2]*x+e[6]*y+e[10]*z); }
    return vector.toArray() as [number,number,number];
  };
  const [sx,sy,sz]=[Math.abs(t.scale.x),Math.abs(t.scale.y),Math.abs(t.scale.z)];
  const intrinsicPrimitive: GeometryIntrinsicPrimitive | undefined = object.type === "plane" ? {kind:"plane"}
    : object.type === "sphere" && sx===sy && sy===sz && Number.isFinite(radius*sx) ? {kind:"sphere",radius:radius*sx}
    : object.type === "cylinder" && sx===sz && Number.isFinite(number("radiusTop",1)*sx) ? {kind:"cylinder",radius:number("radiusTop",1)*sx,axialScale:sy}
    : undefined;
  return { ...torus, intrinsicPrimitive, id: `object:${object.id}`, label: `${object.name} · exact ${object.type} chart`, revision,
    units: {...torus.units, position:"scene-unit"},
    domain: { u: {...base.domain.u, ...(object.type === "plane" ? {min:-number("width",2)/2,max:number("width",2)/2} : {}),
      ...(object.type === "torus" ? {max:arc,periodic:arc===Math.PI*2,seam:arc===Math.PI*2?"identified" as const:"none" as const} : {})},
      v: {...base.domain.v, ...(object.type === "plane" ? {min:-number("height",2)/2,max:number("height",2)/2}
        : object.type === "cylinder" ? {min:-number("height",2)/2,max:number("height",2)/2} : {})} },
    orientation: {sign: (matrix.determinant()<0 ? -base.orientation.sign : base.orientation.sign) as 1|-1,
      description: `${base.orientation.description}; world transform applied`},
    formula: torus.formula.map(expression => `world(${expression}; ${JSON.stringify(p)})`) as unknown as readonly [string,string,string],
    evaluate: transform(torus.evaluate,true), derivativeU: transform(torus.derivativeU,false), derivativeV: transform(torus.derivativeV,false),
    derivativeUU: transform(torus.derivativeUU,false), derivativeUV: transform(torus.derivativeUV,false), derivativeVV: transform(torus.derivativeVV,false) };
}
