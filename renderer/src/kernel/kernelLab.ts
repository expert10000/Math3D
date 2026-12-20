import { compileMathematicalNumericExpression, formatMathematicalLatex, parseMathematicalExpression, structuralHash } from "@math3d/core";
import { matrixMethod, rational, type Method, type Request } from "@math3d/core/mathExecution";
import { parseOperation } from "./mathProviders";
import { retainChecks } from "./mathVerification";
import type { Run } from "./providerComparison";

export const recipes = {
  differentiate:"Differentiate in x. Try sin(x^2) or a polynomial over Q.",
  simplify:"Normalize a polynomial or reduce sqrt(p²) with the selected sign assumptions.",
  expand:"Collect coefficients of a polynomial in x.",
  factor:"Factor over Q. Verification reconstructs the product.",
  integrate:"Find a polynomial primitive with zero constant.",
  rationalRoots:"Find distinct rational roots in the selected domain.",
  quadrature:"Estimate the integral on [0,1] and compare against a polynomial reference.",
  inverse:"Invert a square rational matrix. Use spaces between columns and semicolons between rows.",
  determinant:"Compute an exact determinant over Q.",
  rank:"Compute the rank of a rectangular rational matrix.",
} satisfies Partial<Record<Method,string>>;
export type LabInput={text:string;method:keyof typeof recipes;domain:Request["domain"]};
export type Snapshot={input:LabInput;run:Run};
export const initial:LabInput={text:"x^3 - 3*x + 1",method:"differentiate",domain:"real"};

export function polynomial(row:string[]) {
  if(!Array.isArray(row)||!row.length||row.length>14||!row.every(x=>rational(x,256))) throw Error("Invalid polynomial");
  const terms:string[]=[];
  for(let i=row.length-1;i>=0;i--) {
    const c=row[i];
    if(c==="0")continue;
    const magnitude=c.replace(/^-/,"");
    const factor=i===0?magnitude:(magnitude==="1"?"":magnitude+"*")+(i===1?"x":"x^"+i);
    terms.push((c.startsWith("-")?"-":terms.length?"+":"")+factor);
  }
  return terms.join("") || "0";
}
export function resultFormula(run:Run):string|null {
  const {kind,value}=run.primary.output;
  if(kind==="polynomial")return polynomial(value as string[]);
  if(kind==="rational"&&rational(value,256))return value;
  if(kind==="factors")return (value as string[][]).map(row=>"("+polynomial(row)+")").join("*");
  if(kind==="expression") {
    const {operator,argument}=value as {operator:string;argument:string[]};
    return (operator==="abs"?"abs":operator==="negate"?"-":"")+"("+polynomial(argument)+")";
  }
  if(kind==="product") {
    const {factor,argument,multiplier}=value as {factor:string;argument:string[];multiplier:string[]};
    if(!["sin","cos","exp"].includes(factor))throw Error("Invalid outer function");
    return "("+polynomial(multiplier)+")*"+factor+"("+polynomial(argument)+")";
  }
  return null;
}
export function plotData(formula:string,domain:Request["domain"]) {
  const sampled=samplePlot(formula,domain);
  return sampled?.plot??null;
}
export function samplePlot(formula:string,domain:Request["domain"]) {
  const parsed=parseMathematicalExpression(formula,[{id:"x",name:"x"}]);
  if(!parsed.ok)return null;
  const plan=compileMathematicalNumericExpression(parsed.ast);
  const left=domain==="positive"?0.01:-3, right=3;
  const points=Array.from({length:201},(_,i)=>{
    const x=left+(right-left)*i/200, y=plan.evaluate({x}).value;
    if(typeof y!=="number"||!Number.isFinite(y))throw Error("Undefined plot sample");
    return {x,y};
  });
  const min=Math.min(0,...points.map(p=>p.y)),max=Math.max(0,...points.map(p=>p.y));
  const sx=(x:number)=>38+440*(x-left)/(right-left);
  const sy=(y:number)=>168-145*(y-min)/(max-min||1);
  if(!Number.isFinite(max-min))throw Error("Plot range overflow");
  return {samples:points.map(({x,y})=>({x,y,cx:sx(x),cy:sy(y)})),plot:{left,right,min,max,axisX:sx(Math.max(0,left)),axisY:sy(0),latex:formatMathematicalLatex(parsed.ast),
    path:points.map(({x,y},i)=>(i?"L":"M")+sx(x).toFixed(2)+" "+sy(y).toFixed(2)).join(" ")}};
}
const key="math3d.kernelLab.v1";
export function readLab(storage:Storage):Snapshot[] {
  const raw=storage.getItem(key)??"[]";
  if(raw.length>1500000)throw Error("Oversized history");
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>20)throw Error("Invalid history");
  return records.map(({version,hash,snapshot}:{version:number;hash:string;snapshot:Snapshot})=>{
    if(version!==1||structuralHash(snapshot)!==hash)throw Error("Saved record integrity mismatch");
    const {input,run}=snapshot;
    if(!Object.hasOwn(recipes,input.method)||typeof input.text!=="string"||!["real","positive"].includes(input.domain)||
      structuralHash(parseOperation(input.text,input.method,input.domain))!==structuralHash(run.request)||
      typeof run.primary.backendId!=="string"||!Number.isFinite(run.elapsedMs))throw Error("Invalid saved operation");
    for(const job of [run.primary,...(run.comparison?[run.comparison]:[])]) {
      if(job.evidence.inputHash!==structuralHash(run.request)||job.evidence.outputHash!==structuralHash(job.output)||
        job.evidence.jobId!==job.jobId)throw Error("Saved verification mismatch");
    }
    return snapshot;
  });
}
export function saveLab(storage:Storage,snapshot:Snapshot) {
  const {run}=snapshot;
  const snapshots=[snapshot,...readLab(storage).filter(item=>item.run.primary.jobId!==run.primary.jobId)].slice(0,20);
  const raw=JSON.stringify(snapshots.map(s=>({version:1,snapshot:s,hash:structuralHash(s)})));
  if(raw.length>1500000)throw Error("History full. Export JSON instead.");
  retainChecks(storage,[run.primary,...(run.comparison?[run.comparison]:[])].map(job=>
    ({...job.evidence,backendId:job.backendId,backendVersion:job.backendVersion})));
  storage.setItem(key,raw);
  if(typeof window!=="undefined")window.dispatchEvent(new Event("journey-saved"));
  return snapshots;
}
export function describeInput(input:LabInput) {
  return matrixMethod(input.method)?"Matrix over Q":"x ∈ "+(input.domain==="positive"?"(0, ∞)":"ℝ");
}
