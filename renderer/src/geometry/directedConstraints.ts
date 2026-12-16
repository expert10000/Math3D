import { validConstraintAnchor, type ConstraintAnchor } from "./constraintAnchors";
import { Euler, Quaternion, Vector3 } from "three";
import { geometryConstructedCurveSource, geometryConstructedSurfaceSource, type GeometryObject } from "./proceduralObjects";

export const CONSTRAINTS = "math3d.geometry.directedConstraints.v1";
export const constraintKinds = [
  "Coincident", "Parallel", "Perpendicular", "Collinear", "Coplanar", "Equal length",
  "Equal radius", "Concentric", "Tangent", "Symmetric", "Fixed distance", "Fixed angle",
  "Point on curve", "Point on surface", "Fixed radius", "Point on Z axis", "Match orientation", "Point on line", "Point on plane",
] as const;
export type ConstraintKind = typeof constraintKinds[number];
export type DirectedConstraint = {
  id: string;
  kind: ConstraintKind;
  target: string;
  source?: string;
  mirror?: string;
  value?: number;
  u?: number;
  v?: number;
  side?: 1 | -1;
  enabled: boolean;
  mode: "drive" | "check" | "solve";
  targetAnchor?: ConstraintAnchor;
  sourceAnchor?: ConstraintAnchor;
  valueExpression?: string;
  showMarker?: boolean;
};
export type ConstraintState = "Satisfied" | "Unsatisfied" | "Redundant" | "Conflicting" | "Blocked" | "Disabled" | "Unavailable";
export type ConstraintRow = {
  definition: DirectedConstraint;
  state: ConstraintState;
  residual?: number;
  angularResidual?: number;
  message?: string;
  evaluatedValue?: number;
};
type Channel = "position" | "rotation" | "scale";
type Rank = Partial<Record<Channel, number>>;
const DEG = Math.PI / 180;
const LENGTH_TOL = 1e-6;
const ANGLE_TOL = 1e-6;
const vec = ({x,y,z}: {x:number;y:number;z:number}) => new Vector3(x,y,z);
const xyz = (v: Vector3) => ({x:v.x,y:v.y,z:v.z});
const rotation = (o: GeometryObject) => new Quaternion().setFromEuler(new Euler(
  o.transform.rotation.x*DEG,o.transform.rotation.y*DEG,o.transform.rotation.z*DEG,"XYZ"));
const origin = (o: GeometryObject) => vec(o.transform.position);
const axis = (o: GeometryObject, normal=false) => new Vector3(normal?0:1,0,normal?1:0).applyQuaternion(rotation(o));
const planeRotation = (o:GeometryObject) => new Quaternion().setFromEuler(new Euler(
  o.type==="plane"&&o.params.axis==="xz"?-Math.PI/2:0,
  o.type==="plane"&&o.params.axis==="yz"?Math.PI/2:0,0));
const planeNormal=(o:GeometryObject)=>new Vector3(0,0,1).applyQuaternion(planeRotation(o)).applyQuaternion(rotation(o));
const length = (o: GeometryObject) => {
  if(o.type!=="box" && o.type!=="plane") throw Error("Equal length requires boxes or planes (local X width).");
  const l=Number(o.params.width)*(o.type==="plane"&&o.params.axis==="yz"?o.transform.scale.z:o.transform.scale.x);
  if(!(l>0) || !Number.isFinite(l)) throw Error("Invalid width.");
  return l;
};
const radius = (o: GeometryObject) => {
  if(o.type!=="sphere") throw Error("Requires spherical objects.");
  const {x,y,z}=o.transform.scale;
  const r=Number(o.params.radius??1)*x;
  if(!(r>0) || !Number.isFinite(r) || Math.abs(x-y)>1e-12 || Math.abs(x-z)>1e-12)
    throw Error("Requires a positive, uniformly scaled sphere.");
  return r;
};
const world = (o:GeometryObject,p:Vector3) => p.multiply(vec(o.transform.scale)).applyQuaternion(rotation(o)).add(origin(o));
const perpendicular = (v:Vector3) => new Vector3(Math.abs(v.x)<.8?1:0,Math.abs(v.x)<.8?0:1,0).addScaledVector(v,-(Math.abs(v.x)<.8?v.x:v.y)).normalize();
const projectDirection = (v:Vector3,n:Vector3) => {
  const d=v.clone().addScaledVector(n,-v.dot(n));
  return d.lengthSq()>1e-20?d.normalize():perpendicular(n);
};
const radial = (p:Vector3,q:Vector3) => {
  const d=p.clone().sub(q);
  return d.lengthSq()>1e-20?d.normalize():new Vector3(1,0,0);
};
const unsignedAngle = (a:Vector3,b:Vector3) => Math.atan2(a.clone().cross(b).length(),Math.abs(a.dot(b)))/DEG;
const directedAngle = (a:Vector3,b:Vector3) => Math.atan2(a.clone().cross(b).length(),a.dot(b))/DEG;
export function validateConstraint(c:unknown): c is DirectedConstraint {
  if(!c || typeof c!=="object") return false;
  const d=c as DirectedConstraint;
  if(typeof d.id!=="string"||!d.id||typeof d.target!=="string"||!d.target||
    !constraintKinds.includes(d.kind)||typeof d.enabled!=="boolean"||
    !["drive","check","solve"].includes(d.mode)) return false;
  if(d.targetAnchor!==undefined&&!validConstraintAnchor(d.targetAnchor)||d.sourceAnchor!==undefined&&!validConstraintAnchor(d.sourceAnchor))return false;
  if((d.targetAnchor||d.sourceAnchor||d.kind==="Point on line"||d.kind==="Point on plane")&&d.mode==="drive")return false;
  if(d.valueExpression!==undefined&&(typeof d.valueExpression!=="string"||!d.valueExpression.trim()||d.valueExpression.length>256))return false;
  if(d.showMarker!==undefined&&typeof d.showMarker!=="boolean")return false;
  if(d.kind!=="Fixed radius" && (typeof d.source!=="string"||!d.source||d.target===d.source)) return false;
  if(d.kind==="Symmetric" && (typeof d.mirror!=="string"||!d.mirror||d.mirror===d.target||d.mirror===d.source)) return false;
  if(["Fixed radius","Fixed distance","Fixed angle"].includes(d.kind) &&
     !d.valueExpression&&(typeof d.value!=="number"||!Number.isFinite(d.value)||d.value<0||
       d.kind==="Fixed radius"&&d.value<=0||d.kind==="Fixed angle"&&d.value>180)) return false;
  if(["Point on curve","Point on surface"].includes(d.kind) &&
     (typeof d.u!=="number"||!Number.isFinite(d.u)||d.u<0||d.u>1)) return false;
  if(d.kind==="Point on surface" && (typeof d.v!=="number"||!Number.isFinite(d.v)||d.v<0||d.v>1)) return false;
  return d.side===undefined||d.side===1||d.side===-1;
}
export function restoreConstraints(raw:unknown): DirectedConstraint[] {
  if(!Array.isArray(raw)) return [];
  const ids=new Set<string>();
  return raw.filter((c):c is DirectedConstraint=>{
    if(!validateConstraint(c)||ids.has(c.id)) return false;
    ids.add(c.id); return true;
  });
}
function rankOf(c:DirectedConstraint):Rank {
  switch(c.kind) {
    case "Coincident": case "Concentric": case "Symmetric": case "Point on curve": case "Point on surface": return {position:3};
    case "Fixed distance": return {position:c.value===0?3:1};
    case "Tangent": return {position:1};
    case "Point on Z axis": return {position:2};
    case "Collinear": return {position:2,rotation:2};
    case "Coplanar": return {position:1,rotation:2};
    case "Parallel": return {rotation:2};
    case "Match orientation": return {rotation:3};
    case "Perpendicular": return {rotation:1};
    case "Fixed angle": return {rotation:c.value===0||c.value===180?2:1};
    default: return {scale:1};
  }
}
function sourceIds(c:DirectedConstraint):string[] {
  return c.kind==="Fixed radius"?[]:c.kind==="Symmetric"?[c.source!,c.mirror!]:[c.source!];
}
function key(c:DirectedConstraint) {
  return JSON.stringify([c.kind,...sourceIds(c),
    ["Fixed radius","Fixed distance","Fixed angle"].includes(c.kind)?c.value:null,
    c.kind==="Point on curve"||c.kind==="Point on surface"?c.u:null,
    c.kind==="Point on surface"?c.v:null,c.kind==="Tangent"?c.side??1:null]);
}
export function evaluateDirectedRecipe(c:DirectedConstraint,a:GeometryObject,lookup:(id:string)=>GeometryObject) {
  const b=c.kind==="Fixed radius"?a:lookup(c.source!);
  const p=origin(a),q=origin(b), x=axis(a), y=axis(b), n=planeNormal(b);
  let desired=p.clone(), orient:Vector3|undefined, normal=false, ratio=1, linear=0, angular=0;
  switch(c.kind) {
    case "Point on line": case "Point on plane": throw Error("Use coupled solve or check mode.");
    case "Coincident": desired=q; linear=p.distanceTo(q); break;
    case "Concentric": radius(a); radius(b); desired=q; linear=p.distanceTo(q); break;
    case "Point on Z axis": { const z=axis(b,true); desired=q.clone().addScaledVector(z,p.clone().sub(q).dot(z)); break; }
    case "Collinear":
      desired=q.clone().addScaledVector(y,p.clone().sub(q).dot(y));
      orient=y.clone().multiplyScalar(x.dot(y)<0?-1:1); angular=unsignedAngle(x,y); break;
    case "Coplanar":
      desired=p.clone().addScaledVector(n,-p.clone().sub(q).dot(n));
      normal=true; orient=n.clone().multiplyScalar(planeNormal(a).dot(n)<0?-1:1); angular=unsignedAngle(planeNormal(a),n); break;
    case "Match orientation": {
      const relative=rotation(a).invert().multiply(rotation(b));
      angular=2*Math.atan2(Math.hypot(relative.x,relative.y,relative.z),Math.abs(relative.w))/DEG; break;
    }
    case "Parallel": orient=y.clone().multiplyScalar(x.dot(y)<0?-1:1); angular=unsignedAngle(x,y); break;
    case "Perpendicular": orient=projectDirection(x,y); angular=Math.abs(90-directedAngle(x,y)); break;
    case "Fixed angle":
      orient=y.clone().multiplyScalar(Math.cos(c.value!*DEG)).addScaledVector(projectDirection(x,y),Math.sin(c.value!*DEG)).normalize();
      angular=Math.abs(directedAngle(x,y)-c.value!); break;
    case "Equal length": ratio=length(b)/length(a); linear=Math.abs(length(a)-length(b)); break;
    case "Equal radius": ratio=radius(b)/radius(a); linear=Math.abs(radius(a)-radius(b)); break;
    case "Fixed radius": ratio=c.value!/radius(a); linear=Math.abs(radius(a)-c.value!); break;
    case "Fixed distance": desired=q.clone().addScaledVector(radial(p,q),c.value!); break;
    case "Tangent": {
      const r=radius(a);
      if(b.type==="plane") desired=p.clone().addScaledVector(n,(c.side??1)*r-p.clone().sub(q).dot(n));
      else if(b.type==="sphere") desired=q.clone().addScaledVector(radial(p,q),r+radius(b));
      else throw Error("Choose a plane or sphere as the tangent source.");
      break;
    }
    case "Symmetric": {
      const m=lookup(c.mirror!), mp=origin(m), mn=planeNormal(m);
      desired=q.clone().addScaledVector(mn,-2*q.clone().sub(mp).dot(mn)); break;
    }
    case "Point on curve": {
      const curve=b.type==="constructed"&&String(b.params.constructionKind).startsWith("curve-")&&geometryConstructedCurveSource(b.params);
      if(!curve) throw Error("Choose a constructed centreline curve.");
      desired=world(b,curve.getPoint(c.u!)); break;
    }
    case "Point on surface": {
      if(b.type==="sphere") {
        const r=Number(b.params.radius??1),longitude=c.u!*2*Math.PI,latitude=(c.v!-.5)*Math.PI;
        if(!(r>0)) throw Error("Invalid sphere radius.");
        desired=world(b,new Vector3(r*Math.cos(latitude)*Math.cos(longitude),r*Math.sin(latitude),r*Math.cos(latitude)*Math.sin(longitude)));
      } else if(b.type==="plane") {
        desired=world(b,new Vector3((c.u!-.5)*Number(b.params.width),(c.v!-.5)*Number(b.params.height),0).applyQuaternion(planeRotation(b)));
      } else {
        const surface=b.type==="constructed"&&geometryConstructedSurfaceSource(b.params);
        if(!surface) throw Error("Choose a sphere, plane or constructed parametric surface.");
        desired=world(b,surface(c.u!,c.v!));
      }
      break;
    }
  }
  const rank=rankOf(c);
  const transform={...a.transform};
  if(rank.position) { linear=p.distanceTo(desired); transform.position=xyz(desired); }
  if(c.kind==="Match orientation") transform.rotation={...b.transform.rotation};
  else if(rank.rotation&&orient) {
    const quat=new Quaternion().setFromUnitVectors(normal?planeNormal(a):axis(a),orient).multiply(rotation(a));
    const r=new Euler().setFromQuaternion(quat,"XYZ");
    transform.rotation={x:r.x/DEG,y:r.y/DEG,z:r.z/DEG};
  }
  if(rank.scale) transform.scale=xyz(vec(a.transform.scale).multiplyScalar(ratio));
  if(!Number.isFinite(linear)||!Number.isFinite(angular)||
    !Object.values(transform).every(v=>Object.values(v).every(Number.isFinite)) ||
    !Object.values(transform.scale).every(v=>v>=1e-6)) throw Error("Nonfinite or unsupported transform.");
  return {transform,linear,angular,rank};
}
const satisfied=(r:ReturnType<typeof evaluateDirectedRecipe>)=>r.linear<=LENGTH_TOL&&r.angular<=ANGLE_TOL;

/** One directed driver per transform channel. No iteration or general nonlinear solve. */
export function solveDirectedConstraints(objects:GeometryObject[], definitions:DirectedConstraint[], locked:ReadonlySet<string>=new Set(), unavailableSources:ReadonlySet<string>=new Set()) {
  const map=new Map(objects.map(o=>[o.id,o]));
  const rows=new Map<string,ConstraintRow>();
  const groups=new Map<string,DirectedConstraint[]>();
  const resolved=new Set<string>(), failed=new Set<string>(), visiting=new Set<string>();
  const ranks=new Map<string,number>();
  const report=(d:DirectedConstraint,state:ConstraintState,message?:string,r?:ReturnType<typeof evaluateDirectedRecipe>) =>
    rows.set(d.id,{definition:d,state,message,residual:r?.linear,angularResidual:r?.angular});
  const lookup=(id:string)=>{const o=map.get(id);if(!o)throw Error("Missing object "+id);return o;};
  for(const d of definitions) {
    if(!d.enabled) report(d,"Disabled");
    else if(d.mode==="solve") report(d,"Blocked","Use the coupled constraint system.");
    else if(d.mode==="drive") groups.set(d.target,[...(groups.get(d.target)??[]),d]);
  }
  function visit(id:string):boolean {
    if(resolved.has(id)) return !failed.has(id);
    if(visiting.has(id)) return false;
    visiting.add(id);
    const all=groups.get(id)??[];
    let valid=true;
    for(const d of all) for(const source of sourceIds(d)) if(unavailableSources.has(source)||!visit(source)) valid=false;
    const finish=(ok:boolean)=>{visiting.delete(id);resolved.add(id);if(!ok)failed.add(id);return ok;};
    if(!valid) {
      all.forEach(d=>report(d,"Blocked","Dependency cycle, legacy driver or unresolved upstream driver."));
      return finish(false);
    }
    if(!all.length) return finish(true);
    if(locked.has(id)) {
      all.forEach(d=>report(d,"Blocked","Target is locked or controlled by another construction."));
      return finish(false);
    }
    const unique:DirectedConstraint[]=[];
    const channels=new Set<string>();
    const duplicates=new Map<string,DirectedConstraint>();
    let count=0;
    for(const d of all) {
      const match=unique.find(u=>key(u)===key(d));
      if(match) { duplicates.set(d.id,match); continue; }
      const rank=rankOf(d);
      if(Object.keys(rank).some(ch=>channels.has(ch))) {
        const incompatible=unique.some(u=>u.kind===d.kind&&u.source===d.source&&
          ["Fixed distance","Fixed radius","Fixed angle"].includes(d.kind)&&u.value!==d.value);
        all.forEach(e=>report(e,incompatible?"Conflicting":"Blocked",incompatible?
          "Different required values for the same quantity.":"Overlapping driver channels need a general solver. Disable one or use Check only."));
        return finish(false);
      }
      Object.keys(rank).forEach(ch=>channels.add(ch));
      count+=Object.values(rank).reduce((s,n)=>s+n,0);
      unique.push(d);
    }
    try {
      let target=lookup(id);
      // Size before translation, since sphere tangency depends on radius.
      for(const d of unique.sort((a,b)=>Number(!!rankOf(b).scale)-Number(!!rankOf(a).scale))) {
        const r=evaluateDirectedRecipe(d,target,lookup);
        if(!satisfied(r)) target={...target,transform:r.transform};
      }
      const checked=unique.map(d=>[d,evaluateDirectedRecipe(d,target,lookup)] as const);
      if(checked.some(([,r])=>!satisfied(r))) throw Error("Directed updates did not satisfy all constraints.");
      map.set(id,target); ranks.set(id,count);
      checked.forEach(([d,r])=>report(d,"Satisfied",undefined,r));
      for(const d of all) if(duplicates.has(d.id)) report(d,"Redundant","Identical active driver.",evaluateDirectedRecipe(d,target,lookup));
      return finish(true);
    } catch(e) {
      all.forEach(d=>report(d,"Unavailable",e instanceof Error?e.message:"Invalid geometry."));
      return finish(false);
    }
  }
  for(const id of groups.keys()) visit(id);
  for(const d of definitions) if(d.enabled&&d.mode==="check") {
    if(d.targetAnchor||d.sourceAnchor||d.valueExpression){report(d,"Blocked","Use the coupled constraint system.");continue;}
    try {
      const r=evaluateDirectedRecipe(d,lookup(d.target),lookup);
      report(d,satisfied(r)?"Satisfied":"Unsatisfied",undefined,r);
    } catch(e) { report(d,"Unavailable",e instanceof Error?e.message:"Invalid geometry."); }
  }
  // Report actual residuals for blocked rows where their geometry is evaluable.
  for(const row of rows.values()) if(row.residual===undefined&&row.definition.enabled) {
    try {
      const r=evaluateDirectedRecipe(row.definition,lookup(row.definition.target),lookup);
      row.residual=r.linear; row.angularResidual=r.angular;
    } catch { /* missing/unsupported source */ }
  }
  return {objects:objects.map(o=>map.get(o.id)!),rows:definitions.map(d=>rows.get(d.id)!),
    degrees:objects.map(o=>({id:o.id,remaining:failed.has(o.id)?null:locked.has(o.id)?0:7-(ranks.get(o.id)??0),
      locked:locked.has(o.id)}))};
}
