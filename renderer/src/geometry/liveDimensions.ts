import { Box3, Euler, Matrix4, Vector3 as V } from "three";
import { closest, face, integrate, vertex, type Mesh } from "./dimensionMesh";
import { geometryConstructedCurveSource, type GeometryObjectTransform } from "./proceduralObjects";

export const DIMENSIONS = "math3d.geometry.dimensions.v1";
export const tools = {
  "Point distance":"PP", "Point to line":"PE", "Point to plane":"PF", "Line distance":"EE",
  "Minimum distance":"OO", "Clearance":"OO", "Vector angle":"EE", "Dihedral angle":"FF",
  "Segment length":"E", "Curve length":"O", "Perimeter":"O", "Face area":"F", "Surface area":"O",
  "Volume":"O", "Surface centroid":"O", "Solid centroid":"O", "Centre of mass":"O",
  "Moment of inertia":"O", "Axis-aligned box":"O", "Oriented box":"O",
  "Radius":"O", "Diameter":"O", "Coordinates":"P", "Perpendicular":"EE",
  "Equal length":"EE", "Parallel":"EE", "Right angle":"EE", "Circle by dimension":"P"
} as const;
export type Tool = keyof typeof tools;
export type Anchor = {id:string; indices:number[]; topology?:string};
export type Dimension = { id:string; tool:Tool; refs:Anchor[]; density?:number; driver?:string; hidden?:boolean };
export type Source = {
  object:{transform:GeometryObjectTransform; type?:string; params?:Record<string,number|string|boolean>};
  mesh:Mesh;
};
export type Resolve = (id:string)=>Source|null;
export const lengthTools:Tool[]=["Point distance","Point to line","Point to plane","Line distance","Minimum distance",
  "Clearance","Segment length","Curve length","Perimeter","Radius","Diameter"];

export function restoreDimensions(raw:unknown):Dimension[] {
  if(!Array.isArray(raw)) return [];
  const ids=new Set<string>();
  return raw.filter((d:Dimension)=>{
    if(!d || typeof d.id!=="string" || !/^[A-Za-z]\w{0,31}$/.test(d.id) || ids.has(d.id) ||
      !Object.hasOwn(tools,d.tool) || typeof d.tool!=="string" || !Array.isArray(d.refs) ||
      d.refs.length!==tools[d.tool].length || (d.driver!==undefined && typeof d.driver!=="string") ||
      (d.hidden!==undefined && typeof d.hidden!=="boolean") ||
      (d.density!==undefined && (!Number.isFinite(d.density) || d.density<=0))) return false;
    if(!d.refs.every((r,i)=>r && typeof r.id==="string" && Array.isArray(r.indices) &&
      (r.topology===undefined || typeof r.topology==="string") &&
      r.indices.every(n=>Number.isSafeInteger(n)&&n>=0) &&
      ({P:[0,1],E:[2],F:[1],O:[0]}[tools[d.tool][i]]?.includes(r.indices.length)))) return false;
    ids.add(d.id);
    return true;
  });
}

export function topology(m:Mesh) {
  let hash=2166136261;
  if(m.indices) for(const n of m.indices) hash=Math.imul(hash^n,16777619);
  return [m.positions.length,m.indices?.length??0,hash].join("/");
}
const vec=(v:{x:number;y:number;z:number})=>new V(v.x,v.y,v.z);
function unit(v:V) {
  if(!(v.length()>0)) throw Error("Degenerate direction.");
  return v.clone().normalize();
}
const rotation=(s:Source)=>new Euler(...vec(s.object.transform.rotation).multiplyScalar(Math.PI/180).toArray() as [number,number,number]);
function sphereRadius(s:Source) {
  const {type,params,transform:{scale}}=s.object;
  return type==="sphere" && scale.x===scale.y && scale.x===scale.z ? Number(params?.radius??1)*scale.x : 0;
}
export type Reading={value:number|V|string; unit:string; at:V; lines:V[][]; method:string};
function evaluate(d:Dimension,resolve:Resolve,results:Map<string,Reading>):Reading {
  const {tool}=d;
  const inputs=d.refs.map((ref,i)=>{
    const source=resolve(ref.id);
    if(!source) throw Error("Missing source "+ref.id);
    const {mesh}=source;
    if(ref.topology && ref.topology!==topology(mesh)) throw Error("Topology changed. Pick again.");
    const pts=tools[tool][i]==="F" ? face(mesh,ref.indices[0]) : ref.indices.map(n=>vertex(mesh,n));
    const [p=vec(source.object.transform.position),q,r]=pts;
    const axis=q ? q.clone().sub(p) : new V();
    const dir=r ? axis.clone().cross(r.clone().sub(p)) : axis;
    return {source,mesh,p,q,r,axis,dir};
  });
  const [a,b]=inputs;
  const {p,mesh,source}=a;
  const radius=sphereRadius(source);
  const lines:V[][]=[];
  const out=(value:Reading["value"],units="",at=p,method="World coordinates"):Reading=>{
    if((typeof value==="number" && !Number.isFinite(value)) || (value instanceof V && !value.toArray().every(Number.isFinite)))
      throw Error("Undefined result.");
    return {value,unit:units,at,lines,method};
  };
  const linear=(x:V,y:V,method?:string)=>{
    lines.push([x,y]);
    return out(x.distanceTo(y),"u",x.clone().lerp(y,.5),method);
  };
  switch(tool) {
    case "Coordinates": return out(p,"u");
    case "Point distance": return linear(p,b.p);
    case "Segment length": return linear(p,a.q);
    case "Point to line":
    case "Point to plane": {
      const n=unit(b.dir), delta=p.clone().sub(b.p);
      const projection=n.multiplyScalar(n.dot(delta));
      return linear(p,tool==="Point to line"? b.p.clone().add(projection) : p.clone().sub(projection));
    }
    case "Line distance": {
      const u=unit(a.dir),v=unit(b.dir),w=b.p.clone().sub(p),cross=u.clone().cross(v);
      const t=cross.lengthSq()<1e-24 ? 0 : w.clone().cross(v).dot(cross)/cross.lengthSq();
      const x=p.clone().addScaledVector(u,t);
      return linear(x,b.p.clone().addScaledVector(v,x.clone().sub(b.p).dot(v)));
    }
    case "Minimum distance":
    case "Clearance": {
      const otherRadius=sphereRadius(b.source);
      if(radius && otherRadius) {
        const axis=b.p.clone().sub(p), distance=axis.length();
        axis.normalize();
        if(distance<radius+otherRadius && (tool==="Clearance" || distance>=Math.abs(radius-otherRadius)))
          return out(0,"u",p,"Analytic spheres");
        if(distance===0) axis.set(1,0,0);
        const inside=distance<Math.abs(radius-otherRadius);
        return linear(p.clone().addScaledVector(axis,inside && otherRadius>radius?-radius:radius),
          b.p.clone().addScaledVector(axis,inside && radius>otherRadius?otherRadius:-otherRadius),"Analytic spheres");
      }
      const [x,y]=closest(mesh,b.mesh,tool==="Clearance");
      return linear(x,y,"Triangle mesh");
    }
    case "Vector angle": case "Dihedral angle": case "Perpendicular":
    case "Parallel": case "Equal length": case "Right angle": {
      const u=unit(a.dir), v=unit(b.dir);
      if(tool==="Dihedral angle" && u.dot(v)<0) v.negate();
      const angle=u.angleTo(v);
      const scale=Math.min(a.axis.length(),b.axis.length())*.25;
      const origin=tool==="Dihedral angle"?p.clone().add(a.q).add(a.r).divideScalar(3):p;
      const x=origin.clone().addScaledVector(u,scale), y=origin.clone().addScaledVector(v,scale);
      if(tool==="Vector angle" || tool==="Dihedral angle") {
        const normal=u.clone().cross(v);
        if(normal.length()<1e-10) normal.copy(u).cross(Math.abs(u.x)<.9?new V(1,0,0):new V(0,1,0));
        normal.normalize();
        const arc=Array.from({length:25},(_,i)=>origin.clone().addScaledVector(u.clone().applyAxisAngle(normal,angle*i/24),scale));
        lines.push([x,origin,y],arc);
        return out(angle*180/Math.PI,"°",arc[12],tool==="Dihedral angle"?"Acute angle of planes":"Directed edge vectors");
      }
      const equal=Math.abs(a.axis.length()-b.axis.length())<=scale*4e-6;
      const ok=tool==="Equal length"?equal:tool==="Parallel"?u.clone().cross(v).length()<1e-6:Math.abs(u.dot(v))<1e-6;
      if(!ok) return out("Unsatisfied","",x);
      if(tool==="Parallel" || tool==="Equal length") {
        for(const e of inputs) {
          const mid=e.p.clone().lerp(e.q,.5), dir=unit(e.axis);
          const side=dir.clone().cross(Math.abs(dir.z)<.9?new V(0,0,1):new V(0,1,0)).normalize().multiplyScalar(scale*.3);
          lines.push([mid.clone().sub(side),mid.clone().addScaledVector(dir,tool==="Parallel"?scale*.3:0),mid.clone().add(side)]);
        }
        return out(tool==="Parallel"?"∥":"≅","",x);
      }
      const corner=x.clone().addScaledVector(v,scale*.45);
      lines.push([origin,x,corner,origin.clone().addScaledVector(v,scale*.45),origin]);
      return out(tool==="Right angle"?"90°":"⊥","",corner);
    }
    case "Circle by dimension": {
      const driver=results.get(d.driver??"");
      if(driver?.unit!=="u" || typeof driver.value!=="number" || !(driver.value>0)) throw Error("Choose a positive length.");
      const circle=Array.from({length:97},(_,i)=>new V(Math.cos(i*Math.PI/48),Math.sin(i*Math.PI/48),0)
        .multiplyScalar(Number(driver.value)).add(p));
      lines.push(circle);
      return out(driver.value,"u",circle[0],"XY circle · radius = "+d.driver);
    }
    case "Radius": case "Diameter": {
      if(!radius) throw Error("Choose a uniformly scaled sphere.");
      return linear(p.clone().setX(p.x-(tool==="Diameter"?radius:0)),p.clone().setX(p.x+radius),"Analytic sphere");
    }
    case "Curve length": {
      const curve=source.object.type==="constructed" && geometryConstructedCurveSource(source.object.params??{});
      if(!curve) throw Error("Choose a constructed curve.");
      const path=curve.getPoints(1024).map(q=>q.multiply(vec(source.object.transform.scale)).applyEuler(rotation(source)).add(p));
      lines.push(path);
      return out(path.slice(1).reduce((s,q,i)=>s+q.distanceTo(path[i]),0),"u",path[512],"Sampled centreline · 1024 segments");
    }
    case "Face area":
      lines.push([p,a.q,a.r,p]);
      return out(a.dir.length()/2,"u²",p.clone().add(a.q).add(a.r).divideScalar(3),"Picked triangle");
    case "Axis-aligned box": case "Oriented box": {
      const mat=new Matrix4().makeRotationFromEuler(tool==="Oriented box"?rotation(source):new Euler());
      const inverse=mat.clone().invert(), bounds=new Box3();
      for(let i=0;i<mesh.positions.length/3;i++) bounds.expandByPoint(vertex(mesh,i).applyMatrix4(inverse));
      const corners=Array.from({length:8},(_,i)=>new V(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z).applyMatrix4(mat));
      for(const bit of [1,2,4]) corners.forEach((v,i)=>{if(!(i&bit)) lines.push([v,corners[i|bit]]);});
      return out(bounds.getSize(new V()),"u",corners[7],tool==="Oriented box"?"Mesh · object axes":"Mesh · world axes");
    }
  }
  const density=d.density??1;
  if(radius) {
    const volume=4*Math.PI*radius**3/3;
    if(tool==="Surface area") return out(4*Math.PI*radius**2,"u²",p,"Analytic sphere");
    if(tool==="Volume") return out(volume,"u³",p,"Analytic sphere");
    if(tool==="Moment of inertia") return out(new V().setScalar(.4*volume*density*radius**2),"m·u²",p,"Analytic sphere · centroidal XYZ");
    if(tool!=="Perimeter") return out(p,"u",p,"Analytic sphere");
  }
  const data=integrate(mesh);
  if(tool==="Perimeter") {
    if(!data.perimeter) throw Error("Choose a polygon or open surface.");
    return out(data.perimeter,"u",data.surface,"Mesh boundary");
  }
  if(tool==="Surface area") return out(data.area,"u²",data.surface,"Triangle mesh");
  if(tool==="Surface centroid") return out(data.surface,"u",data.surface,"Area weighted");
  if(!data.closed) throw Error("Requires a closed, consistently oriented solid.");
  if(tool==="Volume") return out(data.volume,"u³",data.center,"Triangle mesh");
  if(tool==="Moment of inertia") return out(data.inertia.multiplyScalar(density),"m·u²",data.center,"Centroidal XYZ · mesh");
  return out(data.center,"u",data.center,"Volume weighted · mesh");
}

export function measure(definitions:Dimension[],resolve:Resolve) {
  const cache=new Map<string,Source|null>(), results=new Map<string,Reading>();
  return definitions.map(def=>{
    try {
      const reading=evaluate(def,id=>{
        if(!cache.has(id)) cache.set(id,resolve(id));
        return cache.get(id)??null;
      },results);
      results.set(def.id,reading);
      const fmt=(n:number)=>String(Number(n.toPrecision(6)));
      const v=reading.value;
      const text=(v instanceof V ? "("+v.toArray().map(fmt).join(", ")+")" : typeof v==="number"?fmt(v):v)+" "+reading.unit;
      return {def,reading,text};
    } catch(error) { return {def,text:error instanceof Error?error.message:"Invalid measurement"}; }
  });
}
