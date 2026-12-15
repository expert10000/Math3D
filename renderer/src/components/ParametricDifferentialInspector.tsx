import { useState } from "react";
import { MathematicalSurfaceMetricInspector } from "./MathematicalSurfaceMetricInspector";
import { sampleMathematicalParametricRegularity, type ParametricDerivativeMethod, type ParametricDifferentialResult,
  type ParametricDocumentDifferential, type ParametricDifferentialPlan, type ParametricRegularityMask, type MathematicalSurfaceOrientationSign } from "@math3d/core";

const format=(v:number)=>Number(v.toPrecision(7)).toString();
const vector=(v:readonly number[])=>"("+v.map(format).join(", ")+")";
const colors={regular:"#15803d",degenerate:"#b45309",unresolved:"#64748b"} as const;

function DifferentialControls({plan,probePoint,onLocate,sourceOrientationSign}:{
  plan:ParametricDifferentialPlan;probePoint?:readonly number[];onLocate?:(point:readonly number[])=>void;sourceOrientationSign?:MathematicalSurfaceOrientationSign;
}){
  const [values,setValues]=useState(()=>plan.axes.map(a=>String(a.min+(a.max-a.min)/2)));
  const [method,setMethod]=useState<ParametricDerivativeMethod>("automatic");
  const [result,setResult]=useState<ParametricDifferentialResult|null>(null);
  const [mask,setMask]=useState<ParametricRegularityMask|null>(null);
  const point=values.map(v=>v.trim()?Number(v):NaN);
  const valid=point.every((v,i)=>{const a=plan.axes[i]!;return Number.isFinite(v)&&(v>a.min||a.includeMin&&v===a.min)&&(v<a.max||a.includeMax&&v===a.max);});
  const settings={method,maxWork:500000,maxEvaluations:8192};
  const change=(i:number,value:string)=>{setValues(old=>old.map((v,j)=>i===j?value:v));setResult(null);};
  return <div data-testid="parametric-differential-controls" style={{display:"grid",gap:6}}>
    {plan.source&&<small style={{overflowWrap:"anywhere"}}>Source: {plan.source.id} · revision {plan.source.revision}<br/>Generation: {plan.source.structuralHash}</small>}
    {plan.axes.map((a,i)=><label key={a.id}>{a.id} · {format(a.min)} to {format(a.max)}{a.periodic?" (periodic)":""}
      <input type="number" step="any" min={a.min} max={a.max} aria-label={"Differential parameter "+a.id} value={values[i]} onChange={e=>change(i,e.target.value)}/>
    </label>)}
    {probePoint?.length===plan.axes.length&&<button type="button" onClick={()=>{setValues(probePoint.map(String));setResult(null);}}>Use selected probe</button>}
    <label>Derivative policy <select value={method} onChange={e=>{setMethod(e.target.value as ParametricDerivativeMethod);setResult(null);setMask(null);}}>
      <option value="automatic">Automatic differentiation (C05)</option>
      <option value="symbolic">Symbolic derivatives (B03)</option>
      <option value="finite-difference">Finite differences (approximate)</option>
    </select></label>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      <button type="button" disabled={!valid} onClick={()=>setResult(plan.evaluate(point,settings,{deadlineMs:Date.now()+1000}))}>Evaluate derivatives</button>
      {onLocate&&<button type="button" disabled={!valid||result?.status!=="value"} onClick={()=>onLocate(point)}>Locate parameter</button>}
      <button type="button" onClick={()=>setMask(sampleMathematicalParametricRegularity(plan,plan.axes.length===1?[17]:[9,9],settings,{deadlineMs:Date.now()+1000}))}>Sample regularity</button>
    </div>
    {result&&<div role="status" data-testid="parametric-differential-result" style={{overflowWrap:"anywhere"}}>
      <strong style={{color:colors[result.regularity]}}>{result.regularity}</strong> · {result.status} · {result.reason}<br/>
      {result.position&&<>Position {vector(result.position)}<br/></>}
      {result.rankEstimate!==null&&<>Rank {result.rankEstimate}/{plan.axes.length} · threshold {format(result.rankThreshold!)}<br/>Minimum stretch {format(result.minimumStretch!)}<br/></>}
      {result.tangents?.map((t,i)=><div key={i}>∂/∂{plan.axes[i]!.id} {vector(t)}</div>)}
      {result.jacobian&&<div>Jacobian: {result.jacobian.map(vector).join(" ; ")}</div>}
      {result.hessians?.map((h,i)=><div key={i}>Hessian {["x","y","z"][i]}: {h.map(vector).join(" ; ")}</div>)}
      {result.unitTangents===null&&<div>Unit tangents withheld.</div>}
      {result.differenceEvidence&&<div>Refined steps {vector(result.differenceEvidence.steps)} · scaled change {format(result.differenceEvidence.maximumScaledChange)} (heuristic).</div>}
      {result.diagnostic&&<div>{result.diagnostic.message}</div>}
      <small>Binary64 · {result.evaluations} evaluations · {result.work} work units</small>
    </div>}
    {result&&plan.axes.length===2&&plan.ambientDimension===3&&<MathematicalSurfaceMetricInspector differential={result}
      axes={[plan.axes[0]!.id,plan.axes[1]!.id]} sourceOrientationSign={sourceOrientationSign} plan={plan}/>}
    {mask&&<div data-testid="parametric-regularity-mask">
      <strong>Parameter grid</strong> · {mask.status} ({mask.points.length}/{mask.shape.reduce((a,b)=>a*b,1)})<br/>
      <small>{mask.reason} · green regular, amber degenerate, gray unresolved; missing cells were not evaluated.</small>
      <div style={{display:"grid",gridTemplateColumns:"repeat("+(mask.shape.at(-1)??1)+", minmax(0, 1fr))",gap:2,marginTop:4}}>
        {mask.mask.map((value,i)=><button type="button" key={i} style={{padding:0,minHeight:12,background:colors[value],border:"1px solid currentColor"}}
          title={vector(mask.points[i]!)+": "+value+" ("+mask.statuses[i]+")"} aria-label={"Parameter "+vector(mask.points[i]!)+": "+value}
          onClick={()=>{setValues(mask.points[i]!.map(String));setResult(null);}}/>)}
      </div>
      <small>{(["regular","degenerate","unresolved"] as const).map(s=>s+": "+mask.mask.filter(v=>v===s).length).join(" · ")}</small>
    </div>}
    <small>Read-only formula inspection. Rank is tolerance-based, not a proof of regularity; no replacement of the existing scene analysis.</small>
  </div>;
}

/** Key the component by source generation at each call site so stale evidence is discarded. */
export function ParametricDifferentialInspector({prepare,probePoint,onLocate,sourceOrientationSign}:{
  prepare:()=>ParametricDocumentDifferential;probePoint?:readonly number[];onLocate?:(point:readonly number[])=>void;sourceOrientationSign?:MathematicalSurfaceOrientationSign;
}){
  const [adapter,setAdapter]=useState<ParametricDocumentDifferential|null>(null);
  return <details data-testid="parametric-differential-inspector" style={{border:"1px solid #94a3b8",borderRadius:6,padding:6,fontSize:11}}
    onToggle={e=>{if(e.currentTarget.open&&!adapter){try{setAdapter(prepare());}catch(error){setAdapter({status:"invalid",reason:String(error)});}}}}>
    <summary>Shared parametric derivatives</summary>
    {adapter?.status==="ready"?<DifferentialControls plan={adapter.plan} probePoint={probePoint} onLocate={onLocate} sourceOrientationSign={sourceOrientationSign}/>:
      adapter?<p role="status">{adapter.status}: {adapter.reason}</p>:null}
  </details>;
}
