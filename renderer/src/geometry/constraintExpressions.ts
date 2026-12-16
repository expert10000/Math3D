import { compileMathematicalNumericExpression, parseMathematicalExpression } from "@math3d/core";
import { measure, type Dimension } from "./liveDimensions";
import { transformPoint, type LocalMeshLookup } from "./constraintAnchors";
import type { GeometryObject } from "./proceduralObjects";
import type { DirectedConstraint } from "./directedConstraints";
import { Vector3 } from "three";

export const CONSTRAINT_PARAMETERS="math3d.geometry.constraintParameters.v1";
export type ConstraintParameter={name:string;expression:string};
const namePattern=/^[A-Za-z][A-Za-z0-9_]{0,31}$/;
export function restoreConstraintParameters(raw:unknown):ConstraintParameter[]{
  if(!Array.isArray(raw))return [];
  const names=new Set<string>();
  return raw.filter((p):p is ConstraintParameter=>{
    if(!p||typeof p.name!=="string"||!namePattern.test(p.name)||["pi","e","i"].includes(p.name)||names.has(p.name)||
      typeof p.expression!=="string"||!p.expression.trim()||p.expression.length>256)return false;
    names.add(p.name);return true;
  });
}
export type ParameterReading={parameter:ConstraintParameter;value?:number;error?:string};
export function constraintExpressions(parameters:ConstraintParameter[],dimensions:Dimension[],objects:GeometryObject[],moving:Set<string>,mesh:LocalMeshLookup){
  const parameterMap=new Map(parameters.map(p=>[p.name,p])),dimensionMap=new Map(dimensions.map(d=>[d.id,d]));
  const names=[...new Set([...parameterMap.keys(),...dimensionMap.keys()])];
  const byId=new Map(objects.map(o=>[o.id,o]));
  const values=new Map<string,number>(),errors=new Map<string,string>(),active=new Set<string>();
  const measureCache=new Map<string,{value:number;unit:string}>();
  function dimensionValue(id:string) {
    const cached=measureCache.get(id);if(cached)return cached;
    const required=new Set<string>();
    const visit=(name:string)=>{
      if(required.has(name))return;
      required.add(name);
      const d=dimensionMap.get(name);if(!d)throw Error("Unknown measurement "+name);
      if(d.refs.some(ref=>moving.has(ref.id)))throw Error("Measurement "+name+" depends on a constrained target; expression feedback is unsupported.");
      if(d.driver)visit(d.driver);
    };
    visit(id);
    const rows=measure(dimensions.filter(d=>required.has(d.id)),key=>{
      const o=byId.get(key);if(!o)return null;
      const m=mesh(key),positions=new Float32Array(m.positions.length);
      for(let i=0;i<m.positions.length;i+=3)transformPoint(o,new Vector3().fromArray(m.positions,i)).toArray(positions,i);
      return {object:o,mesh:{positions,indices:m.indices}};
    });
    const row=rows.find(r=>r.def.id===id);
    if(!row?.reading||typeof row.reading.value!=="number"||!["u","°"].includes(row.reading.unit))throw Error("Measurement "+id+" is not a valid scalar length or angle.");
    const result={value:row.reading.value,unit:row.reading.unit};measureCache.set(id,result);return result;
  }
  // Track dimensional measurement symbols through parameter expressions. Parameters have numeric, user-declared scene units.
  function compile(expression:string) {
    if(expression.length>256)throw Error("Expression too long.");
    const parsed=parseMathematicalExpression(expression,names.map(name=>({id:name,name})));
    if(!parsed.ok)throw Error(parsed.diagnostic.message);
    return compileMathematicalNumericExpression(parsed.ast);
  }
  function parameter(name:string):number {
    if(values.has(name))return values.get(name)!;
    if(errors.has(name))throw Error(errors.get(name));
    if(active.has(name))throw Error("Parameter cycle at "+name);
    const p=parameterMap.get(name);if(!p)throw Error("Unknown parameter "+name);
    if(dimensionMap.has(name))throw Error("Parameter and measurement share the name "+name);
    active.add(name);
    try {
      const plan=compile(p.expression),bindings:Record<string,number>={};
      for(const id of plan.symbolIds)bindings[id]=parameterMap.has(id)?parameter(id):dimensionValue(id).value;
      const result=plan.evaluate(bindings);
      if(result.status!=="value"||typeof result.value!=="number"||!Number.isFinite(result.value))throw Error("Invalid real parameter "+name);
      values.set(name,result.value);return result.value;
    } catch(e){const message=e instanceof Error?e.message:"Invalid parameter";errors.set(name,message);throw Error(message);}
    finally{active.delete(name);}
  }
  const readings:ParameterReading[]=parameters.map(p=>{
    try{return {parameter:p,value:parameter(p.name)};}catch(e){return {parameter:p,error:e instanceof Error?e.message:"Invalid parameter"};}
  });
  const evaluate=(d:DirectedConstraint):DirectedConstraint=>{
    if(!d.valueExpression)return d;
    if(!["Fixed distance","Fixed radius","Fixed angle"].includes(d.kind))throw Error("Expression is unsupported for this quantity.");
    const plan=compile(d.valueExpression),bindings:Record<string,number>={};
    for(const id of plan.symbolIds){
      if(parameterMap.has(id))bindings[id]=parameter(id);
      else {
        const reading=dimensionValue(id);
        if(reading.unit!==(d.kind==="Fixed angle"?"°":"u"))throw Error("Measurement "+id+" has incompatible units.");
        bindings[id]=reading.value;
      }
    }
    const result=plan.evaluate(bindings);
    if(result.status!=="value"||typeof result.value!=="number"||!Number.isFinite(result.value))throw Error("Expression is not a finite real number.");
    const value=result.value;
    if(value<0||d.kind==="Fixed radius"&&value<=0||d.kind==="Fixed angle"&&value>180)throw Error("Expression value outside the constraint domain.");
    return {...d,value};
  };
  return {readings,evaluate};
}
