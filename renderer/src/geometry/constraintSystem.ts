import { Euler, Quaternion, Vector3 } from "three";
import { solveDirectedConstraints, type DirectedConstraint, type ConstraintRow } from "./directedConstraints";
import { DEG, localConstraintMeshes, rotationOf, vector, type LocalMeshLookup } from "./constraintAnchors";
import { constraintExpressions, type ConstraintParameter } from "./constraintExpressions";
import { ANGULAR_TOLERANCE, LINEAR_TOLERANCE, geometryResidual, residualMagnitude, residualSatisfied, type ConstraintResidual } from "./constraintResiduals";
import { leastSquares, numericalJacobian, numericalRank, type LeastSquaresResult } from "./constraintNumerics";
import type { Dimension } from "./liveDimensions";
import type { GeometryObject } from "./proceduralObjects";

export type ConstraintComponent={ids:string[];variables:number;rank:number|null;remaining:number|null;iterations:number;converged:boolean;residualNorm?:number;message:string};
export type ConstraintMarker={id:string;state:ConstraintRow["state"];kind:DirectedConstraint["kind"];position:Vector3;lines:Vector3[][]};
const sources=(d:DirectedConstraint)=>d.kind==="Fixed radius"?[]:d.kind==="Symmetric"?[d.source!,d.mirror!]:[d.source!];
const references=(d:DirectedConstraint)=>[d.target,...sources(d)];
const xyz=(v:Vector3)=>({x:v.x,y:v.y,z:v.z});
const anchorSignature=(a:DirectedConstraint["targetAnchor"])=>a?[a.kind,a.indices,a.topology,a.objectType]:null;
const signature=(d:DirectedConstraint)=>JSON.stringify([d.kind,d.target,anchorSignature(d.targetAnchor),...sources(d),anchorSignature(d.sourceAnchor),
  d.kind==="Tangent"?d.side??1:null,d.u??null,d.v??null]);

function components(defs:DirectedConstraint[]) {
  const groups:DirectedConstraint[][]=[];
  for(const d of defs){
    const connected=groups.filter(g=>g.some(e=>references(e).some(id=>references(d).includes(id))));
    if(!connected.length){groups.push([d]);continue;}
    const combined=[...connected.flat(),d];
    for(const g of connected)groups.splice(groups.indexOf(g),1);
    groups.push(combined);
  }
  return groups;
}
function componentScale(defs:DirectedConstraint[],lookup:(id:string)=>GeometryObject){
  const objects=[...new Set(defs.flatMap(references))].map(lookup);
  let length=1;
  for(const a of objects)for(const b of objects)length=Math.max(length,vector(a.transform.position).distanceTo(vector(b.transform.position)));
  for(const a of objects)length=Math.max(length,...Object.values(a.transform.scale));
  for(const d of defs)if(d.value!==undefined&&d.kind!=="Fixed angle")length=Math.max(length,d.value);
  return Math.min(1e6,Math.max(1e-3,length));
}
function movedObject(o:GeometryObject,x:number[],offset:number,scale:number):GeometryObject {
  const t=x.slice(offset,offset+7);
  if(t.every(v=>v===0))return o;
  const rv=new Vector3(t[3],t[4],t[5]),angle=rv.length();
  const orientation=angle?new Quaternion().setFromAxisAngle(rv.divideScalar(angle),angle).multiply(rotationOf(o)):rotationOf(o);
  const e=new Euler().setFromQuaternion(orientation,"XYZ"),size=Math.exp(t[6]);
  const transform={position:xyz(vector(o.transform.position).add(new Vector3(t[0],t[1],t[2]).multiplyScalar(scale))),
    rotation:{x:e.x/DEG,y:e.y/DEG,z:e.z/DEG},scale:xyz(vector(o.transform.scale).multiplyScalar(size))};
  if(!Object.values(transform).every(v=>Object.values(v).every(Number.isFinite))||!Object.values(transform.scale).every(v=>v>=1e-6&&v<=1e6))
    throw Error("Transform outside numerical limits.");
  return {...o,transform};
}
function squared(x:number[]){return x.reduce((s,v)=>s+v*v,0);}

export function solveGeometryConstraints(objects:GeometryObject[],definitions:DirectedConstraint[],locked:ReadonlySet<string>=new Set(),
  legacyTargets:ReadonlySet<string>=new Set(),parameters:ConstraintParameter[]=[],dimensions:Dimension[]=[],localMesh?:LocalMeshLookup) {
  const mesh=localMesh??localConstraintMeshes(objects);
  const rows=new Map<string,ConstraintRow>();
  const original=new Map(definitions.map(d=>[d.id,d]));
  const moving=new Set(definitions.filter(d=>d.enabled&&d.mode!=="check").map(d=>d.target));
  const expr=constraintExpressions(parameters,dimensions,objects,moving,mesh);
  const evaluated:DirectedConstraint[]=[];
  const row=(d:DirectedConstraint,state:ConstraintRow["state"],message?:string,r?:ConstraintResidual)=>{
    rows.set(d.id,{definition:original.get(d.id)??d,state,message,...(r?residualMagnitude(r):{}),
      ...(d.valueExpression&&d.value!==undefined?{evaluatedValue:d.value}:{})});
  };
  for(const d of definitions){
    if(!d.enabled){row(d,"Disabled");continue;}
    try {evaluated.push(expr.evaluate(d));}catch(e){row(d,"Unavailable",e instanceof Error?e.message:"Invalid expression");}
  }
  const coupledTargets=new Set(definitions.filter(d=>d.enabled&&d.mode==="solve").map(d=>d.target));
  const directTargets=new Set(definitions.filter(d=>d.enabled&&d.mode==="drive").map(d=>d.target));
  const missingDrivers=new Set(definitions.filter(d=>d.enabled&&d.mode==="drive"&&!evaluated.some(e=>e.id===d.id)).map(d=>d.target));
  let changed=true;
  while(changed){changed=false;for(const d of evaluated)if(d.mode==="drive"&&sources(d).some(id=>missingDrivers.has(id))&&!missingDrivers.has(d.target)){missingDrivers.add(d.target);changed=true;}}
  const directInputs=evaluated.filter(d=>d.mode==="drive"&&!missingDrivers.has(d.target));
  for(const d of evaluated)if(d.mode==="drive"&&missingDrivers.has(d.target))row(d,"Blocked","Unresolved expression or upstream driver.");
  const direct=solveDirectedConstraints(objects,directInputs,new Set([...locked,...coupledTargets]),new Set([...legacyTargets,...coupledTargets]));
  for(const r of direct.rows)rows.set(r.definition.id,{...r,definition:original.get(r.definition.id)!,evaluatedValue:r.definition.valueExpression?r.definition.value:undefined});
  const map=new Map(direct.objects.map(o=>[o.id,o]));
  const degrees=new Map(direct.degrees.map(d=>[d.id,d]));
  // The directed pass sees coupled targets as locked only to guard against cross-solver writes.
  for(const id of coupledTargets)if(degrees.has(id)&&!locked.has(id))degrees.set(id,{id,locked:false,remaining:7});
  for(const id of missingDrivers)if(degrees.has(id)&&!locked.has(id))degrees.set(id,{id,locked:false,remaining:null});
  const diagnostics:ConstraintComponent[]=[];
  const lookup=(id:string)=>{const o=map.get(id);if(!o)throw Error("Missing geometry "+id);return o;};
  const getResidual=(d:DirectedConstraint,get=lookup)=>geometryResidual(d,get,mesh);
  const available=new Map(evaluated.map(d=>[d.id,d]));
  for(const group of components(definitions.filter(d=>d.enabled&&d.mode==="solve"))){
    const defs=group.map(d=>available.get(d.id)??d);
    const targets=[...new Set(defs.map(d=>d.target))];
    const variableIds=targets.filter(id=>!locked.has(id));
    const variables=variableIds.length*7;
    const diagnostic:ConstraintComponent={ids:defs.map(d=>d.id),variables,rank:null,remaining:null,iterations:0,converged:false,message:""};
    diagnostics.push(diagnostic);
    const fail=(message:string,state:ConstraintRow["state"]="Blocked")=>{
      diagnostic.message=message;
      for(const d of defs){
        if(!available.has(d.id))continue;
        let r:ConstraintResidual|undefined;try{r=getResidual(d);}catch{}
        row(d,state,message,r);
      }
      for(const id of variableIds)if(degrees.has(id))degrees.set(id,{id,remaining:null,locked:false});
    };
    if(group.some(d=>!available.has(d.id))){fail("A constraint expression in this component is unavailable.");continue;}
    if(targets.some(id=>directTargets.has(id)||legacyTargets.has(id))||
      defs.some(d=>sources(d).some(id=>legacyTargets.has(id)||directTargets.has(id)&&[...rows.values()].some(r=>r.definition.target===id&&r.definition.mode==="drive"&&!["Satisfied","Redundant"].includes(r.state))))){
      fail("Separate coupled targets from directed or legacy drivers. An unresolved upstream driver cannot be used.");continue;
    }
    if(variables>84||defs.length>64){fail("Component exceeds interactive solver capacity (12 movable objects or 64 constraints).");continue;}
    const conflicts=defs.some((a,i)=>defs.slice(i+1).some(b=>signature(a)===signature(b)&&["Fixed distance","Fixed radius","Fixed angle"].includes(a.kind)&&
      Math.abs(a.value!-b.value!)>2*(a.kind==="Fixed angle"?1e-6:LINEAR_TOLERANCE)));
    if(conflicts){fail("Two fixed quantities for the same references disagree.","Conflicting");continue;}
    try {
      const initial=defs.map(d=>getResidual(d)),scale=componentScale(defs,lookup);
      const positions=new Map(variableIds.map((id,i)=>[id,i*7]));
      const initialVariables=Array<number>(variables).fill(0);
      const candidate=(x:number[])=>{
        const changed=new Map<string,GeometryObject>();
        for(const [id,index] of positions)changed.set(id,movedObject(lookup(id),x,index,scale));
        return (id:string)=>changed.get(id)??lookup(id);
      };
      const ranges:{start:number;linear:number;angular:number}[]=[];
      let offset=0;
      for(const r of initial){ranges.push({start:offset,linear:r.linear.length,angular:r.angular.length});offset+=r.linear.length+r.angular.length;}
      const evaluate=(x:number[])=>{const get=candidate(x);return defs.flatMap(d=>{
        const r=getResidual(d,get);return [...r.linear.map(v=>v/scale),...r.angular];
      });};
      const accepted=(r:number[])=>ranges.every(({start,linear,angular})=>
        Math.hypot(...r.slice(start,start+linear))*scale<=LINEAR_TOLERANCE&&
        Math.hypot(...r.slice(start+linear,start+linear+angular))<=ANGULAR_TOLERANCE);
      let result:LeastSquaresResult=leastSquares(evaluate,initialVariables,accepted);
      // A coincident-distance or collinear-angle start can have a singular derivative.
      // A deterministic second start displaces only the variables and is committed only on success.
      if(!result.converged&&variables){
        const seed=initialVariables.map((_,i)=>i%7===6?0:((i%3)+1)*.025*(i%2===0?1:-1));
        try{
          const retry=leastSquares(evaluate,seed,accepted);
          if(retry.converged||squared(retry.residual)<squared(result.residual))result={...retry,iterations:result.iterations+retry.iterations};
        }catch{/* retain the first result */}
      }
      diagnostic.iterations=result.iterations;diagnostic.residualNorm=Math.sqrt(squared(result.residual));
      diagnostic.converged=result.converged;
      const committed=result.converged?result.x:initialVariables;
      const j=numericalJacobian(evaluate,committed),rank=numericalRank(j);
      diagnostic.rank=rank;diagnostic.remaining=variables-rank;
      diagnostic.message=result.converged?"Residual tolerance reached":result.reason+"; last committed geometry retained.";
      if(!result.converged){
        fail(diagnostic.message,"Unsatisfied");
        // Even when a system is not solved, the local tangent rank is useful. Per-object DOF stays unresolved.
        continue;
      }
      const get=candidate(committed);
      const final=defs.map(d=>getResidual(d,get));
      if(!final.every(residualSatisfied))throw Error("Final physical residual verification failed.");
      // Calculate row contribution and pose-projected DOF before committing any changes.
      const contributions:number[]=[];let prior=0;
      for(const {start,linear,angular} of ranges){
        const next=numericalRank(j.slice(0,start+linear+angular));contributions.push(next-prior);prior=next;
      }
      for(const [id,index] of positions){
        const without=j.map(r=>r.filter((_,k)=>k<index||k>=index+7));
        const remaining=7-Math.min(7,Math.max(0,rank-numericalRank(without)));
        degrees.set(id,{id,remaining,locked:false});
        map.set(id,get(id));
      }
      defs.forEach((d,i)=>row(d,contributions[i]===0?"Redundant":"Satisfied",
        contributions[i]===0?"No independent equation at the solved configuration.":undefined,final[i]));
    }catch(e){diagnostic.converged=false;fail(e instanceof Error?e.message:"Invalid constraint geometry.","Unavailable");}
  }
  for(const d of evaluated)if(d.mode==="check"){
    try{const r=getResidual(d);row(d,residualSatisfied(r)?"Satisfied":"Unsatisfied",undefined,r);}
    catch(e){row(d,"Unavailable",e instanceof Error?e.message:"Invalid geometry.");}
  }
  const markers:ConstraintMarker[]=[];
  for(const d of evaluated){
    const r=rows.get(d.id);if(!r||d.showMarker===false)continue;
    try{
      const data=getResidual(d),points=data.points;
      const position=points[0].clone();
      if(points.length>=2)position.lerp(points[1],.5);
      markers.push({id:d.id,state:r.state,kind:d.kind,position,lines:[...data.outlines.filter(l=>l.length>=2),...(points.length>=2?[points.slice(0,2)]:[])]});
    }catch{/* stale anchors stay in the inspector */}
  }
  return {objects:objects.map(o=>map.get(o.id)!),rows:definitions.map(d=>rows.get(d.id)??{definition:d,state:"Unavailable" as const}),
    degrees:objects.map(o=>degrees.get(o.id)!),components:diagnostics,parameters:expr.readings,markers};
}
