import {useState} from "react";
import {NativeSurfaceCurvatureComparisonPanel} from "./NativeSurfaceCurvatureComparisonPanel";
import {NativeSurfaceIntrinsicInspector} from "./NativeSurfaceIntrinsicInspector";
import {computeMathematicalSurfaceMetric,measureMathematicalSurfaceDirections,computeMathematicalSurfaceCurvature,type ParametricDifferentialResult,type ParametricDifferentialPlan,
  type MathematicalSurfaceOrientationSign,type MathematicalSurfaceMatrix2} from "@math3d/core";

const format=(v:number|null)=>v===null?"Unavailable":Number(v.toPrecision(7)).toString();
const vector=(v:readonly number[])=>"("+v.map(n=>format(n)).join(", ")+")";

function Matrix({matrix,label}:{matrix:MathematicalSurfaceMatrix2;label:string}){
  return <table aria-label={label} style={{borderCollapse:"collapse",fontVariantNumeric:"tabular-nums"}}>
    <tbody>{matrix.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j} style={{padding:"2px 6px",border:"1px solid #94a3b8"}}>{format(v)}</td>)}</tr>)}</tbody>
  </table>;
}

/** Pointwise D02 results use the already selected D01 derivative evidence, never a new independent evaluator. */
export function MathematicalSurfaceMetricInspector({differential,axes,sourceOrientationSign,plan}:{
  differential:ParametricDifferentialResult;axes:readonly [string,string];sourceOrientationSign?:MathematicalSurfaceOrientationSign;plan?:ParametricDifferentialPlan;
}){
  const [orientationSign,setOrientationSign]=useState<MathematicalSurfaceOrientationSign>(sourceOrientationSign??1);
  const [directions,setDirections]=useState(["1","0","0","1"]);
  const metric=computeMathematicalSurfaceMetric(differential,orientationSign);
  const curvature=computeMathematicalSurfaceCurvature(metric);
  const values=directions.map(v=>v.trim()?Number(v):NaN);
  const measure=measureMathematicalSurfaceDirections(metric,values.slice(0,2),values.slice(2));
  const directionAvailable=metric.regularity==="regular"&&(metric.status==="value"||metric.status==="partial")&&metric.metricTensor!==null;
  return <details data-testid="mathematical-surface-metric-inspector" style={{border:"1px solid #94a3b8",borderRadius:6,padding:6}}>
    <summary>Metric and fundamental forms (D02)</summary>
    <div style={{display:"grid",gap:6,overflowWrap:"anywhere"}}>
      <label>Normal orientation <select aria-label="Surface metric normal orientation" value={orientationSign}
        onChange={event=>setOrientationSign(event.target.value==="1"?1:-1)}>
        <option value={1}>+ ordered parameter cross</option>
        <option value={-1}>− reversed parameter cross</option>
      </select></label>
      {sourceOrientationSign!==undefined&&<small>Source cross-product sign: {sourceOrientationSign===1?"+1":"−1"}. Changing it here is inspection only.</small>}
      <div role="status" data-testid="mathematical-surface-metric-result" data-status={metric.status}>
        <strong>{metric.status}</strong> · {metric.reason}<br/>
        <small>Binary64 · {metric.method} · point {vector(metric.parameters)}</small>
        {!!metric.diagnostics.length&&<div>{metric.diagnostics.join(" · ")}</div>}
      </div>
      {metric.firstFundamentalForm&&metric.metricTensor&&<section aria-label="First fundamental form" style={{display:"grid",gap:3}}>
        <strong>First fundamental form I (metric tensor)</strong>
        <small>E = r₁·r₁, F = r₁·r₂, G = r₂·r₂</small>
        <div>E = {format(metric.firstFundamentalForm.E)} · F = {format(metric.firstFundamentalForm.F)} · G = {format(metric.firstFundamentalForm.G)}</div>
        <Matrix label="Metric tensor" matrix={metric.metricTensor}/>
        <div>det I = {format(metric.metricDeterminant)} · Area element = {format(metric.areaElement)}</div>
        <div>Metric condition estimate = {format(metric.metricConditionEstimate)}</div>
        {metric.inverseMetric?<><strong>Inverse metric I⁻¹</strong><Matrix label="Inverse metric" matrix={metric.inverseMetric}/>
          <small>Inverse residual ∞-norm: {format(metric.inverseResidualInfinity)}</small></>:<small>Inverse withheld: {metric.inverseStatus}</small>}
      </section>}
      {metric.normal&&metric.tangentFrame?<section aria-label="Oriented tangent frame">
        <strong>Oriented unit normal and tangent frame</strong>
        <div>n = {vector(metric.normal)}</div>
        <div>t₁ = {vector(metric.tangentFrame.tangentU)} · t₂ = {vector(metric.tangentFrame.tangentV)}</div>
      </section>:<div>Unit normal and tangent frame withheld.</div>}
      {metric.secondFundamentalForm&&metric.secondFormTensor?<section aria-label="Second fundamental form" style={{display:"grid",gap:3}}>
        <strong>Second fundamental form II</strong>
        <small>e = n·r₁₁, f = n·r₁₂, g = n·r₂₂</small>
        <div>e = {format(metric.secondFundamentalForm.e)} · f = {format(metric.secondFundamentalForm.f)} · g = {format(metric.secondFundamentalForm.g)}</div>
        <Matrix label="Second fundamental form tensor" matrix={metric.secondFormTensor}/>
      </section>:<div>Second fundamental form withheld.</div>}
      <details data-testid="native-surface-curvature-result" data-status={curvature.status}>
        <summary>Native curvature (D03)</summary>
        <div role="status"><strong>{curvature.status}</strong> · {curvature.reason}</div>
        <small>Convention S = I⁻¹ II; outward convex surfaces have negative principal curvature.</small>
        <div>Gaussian K = {format(curvature.K)} · mean H = {format(curvature.H)}</div>
        <div>k₁ = {format(curvature.k1)} · k₂ = {format(curvature.k2)}</div>
        {curvature.shapeOperator&&<><strong>Shape operator (parameter basis)</strong><Matrix label="Shape operator" matrix={curvature.shapeOperator}/></>}
        {curvature.orthonormalShapeOperator&&<><strong>Orthonormal tangent-frame operator</strong><Matrix label="Orthonormal shape operator" matrix={curvature.orthonormalShapeOperator}/></>}
        {curvature.principalDirections?<div>Principal directions: {vector(curvature.principalDirections[0])} · {vector(curvature.principalDirections[1])}<br/>
          <small>Scaled eigen residual: {format(curvature.eigenResidual)}</small></div>:
          <div>{curvature.umbilic?"Umbilic — no unique principal directions.":"Principal directions withheld."}</div>}
        {!!curvature.diagnostics.length&&<small>{curvature.diagnostics.join(" · ")}</small>}
      </details>
      {plan&&<NativeSurfaceCurvatureComparisonPanel key={orientationSign+":"+differential.method} plan={plan} method={differential.method} orientationSign={orientationSign}/>}
      {plan&&<NativeSurfaceIntrinsicInspector differential={differential} plan={plan}/>}
      {directionAvailable&&<fieldset style={{display:"grid",gap:4,minWidth:0}}>
        <legend>Local tangent directions</legend>
        {["A","B"].map((label,i)=><div key={label} style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>
          {axes.map((axis,j)=><label key={axis}>{label} · {axis}
            <input type="number" step="any" style={{width:"100%",boxSizing:"border-box"}} aria-label={"Direction "+label+" "+axis}
              value={directions[2*i+j]} onChange={event=>setDirections(old=>old.map((v,k)=>k===2*i+j?event.target.value:v))}/>
          </label>)}
        </div>)}
        <div role="status">
          Length A = {format(measure.firstLength)} · Length B = {format(measure.secondLength)}<br/>
          Inner product = {format(measure.innerProduct)}<br/>
          Angle = {format(measure.angleRadians)} rad {measure.angleRadians!==null&&("("+format(measure.angleRadians*180/Math.PI)+"°)")}<br/>
          {measure.status!=="value"&&<small>{measure.reason}</small>}
        </div>
        <small>Lengths and angles use the metric at this point, not integrated paths or geodesic distance.</small>
      </fieldset>}
    </div>
  </details>;
}
