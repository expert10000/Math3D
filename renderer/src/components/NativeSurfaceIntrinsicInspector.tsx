import {useState} from "react";
import {computeMathematicalIntrinsicConnection,prepareMathematicalIntrinsicField,parseMathematicalExpression,solveMathematicalSurfaceGeodesic,
  type ParametricDifferentialResult,type ParametricDifferentialPlan,type IntrinsicFieldResult,type MathematicalSurfaceGeodesicResult,
  type MathematicalOdeMethod} from "@math3d/core";

const format=(v:number|null)=>v===null?"Unavailable":Number(v.toPrecision(7)).toString();
const vector=(v:readonly number[]|null)=>v?"("+v.map(n=>format(n)).join(", ")+")":"Unavailable";
function Matrix({matrix,label}:{matrix:readonly (readonly number[])[];label:string}){
  return <table aria-label={label} style={{borderCollapse:"collapse",fontVariantNumeric:"tabular-nums"}}><tbody>
    {matrix.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j} style={{padding:"2px 6px",border:"1px solid #94a3b8"}}>{format(v)}</td>)}</tr>)}
  </tbody></table>;
}
function IntrinsicFieldResults({r}:{r:IntrinsicFieldResult}){
  return <section data-testid="native-intrinsic-field-result" data-status={r.status} aria-label="Intrinsic field result">
    <p role="status">{r.status} · {r.reason}</p>
    <div>Value: {vector(r.value)}</div>
    {r.kind==="scalar"?<>
      <div>Gradient (parameter basis): {vector(r.gradient)}</div>
      <div>Gradient (ambient tangent): {vector(r.ambientGradient)}</div>
      {r.covariantHessian&&<><strong>Covariant Hessian</strong><Matrix label="Covariant Hessian" matrix={r.covariantHessian}/></>}
      <div>Laplace–Beltrami: {format(r.laplaceBeltrami)}</div>
    </>:<>
      <div>Ambient tangent vector: {vector(r.ambientVector)}</div>
      {r.covariantDerivative&&<><strong>Covariant derivative ∇ⱼ Vⁱ</strong><Matrix label="Vector covariant derivative" matrix={r.covariantDerivative}/></>}
      <div>Intrinsic divergence: {format(r.divergence)}</div>
    </>}
    <small>Forward AD · {r.evaluations} evaluations · {r.work} work</small>
  </section>;
}
function PreparedInspector({differential,plan}:{differential:ParametricDifferentialResult;plan:ParametricDifferentialPlan}){
  const axes=plan.axes.map(a=>a.id),[u,v]=axes;
  const connection=computeMathematicalIntrinsicConnection(differential);
  const [kind,setKind]=useState<"scalar"|"vector">("scalar");
  const [scalar,setScalar]=useState<string>(u??"u");
  const [components,setComponents]=useState<string[]>(["1","0"]);
  const [velocity,setVelocity]=useState<string[]>(["1","0"]);
  const [duration,setDuration]=useState("1");
  const [continuePeriodic,setPeriodic]=useState(false);
  const [method,setMethod]=useState<MathematicalOdeMethod>("adaptive-rk4");
  const [result,setResult]=useState<IntrinsicFieldResult|null>(null);
  const [geodesic,setGeodesic]=useState<MathematicalSurfaceGeodesicResult|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [pathIndex,setPathIndex]=useState(0);
  const point=differential.parameters;
  const evaluate=()=>{
    setError(null);setResult(null);
    try{
      const formulas=(kind==="scalar"?[scalar]:components).map(source=>{
        const parsed=parseMathematicalExpression(source,axes.map(id=>({id,name:id})));
        if(!parsed.ok)throw Error("Invalid native field formula: "+source);return parsed.ast;
      });
      setResult(prepareMathematicalIntrinsicField(plan,{kind,components:formulas}).evaluate(point,{maxEvaluations:4,maxWork:200000}));
    }catch(e){setError(e instanceof Error?e.message:"Field preparation failed.");}
  };
  const integrate=()=>{
    setError(null);setGeodesic(null);setPathIndex(0);
    const end=duration.trim()?Number(duration):NaN,speed=velocity.map(s=>s.trim()?Number(s):NaN);
    if(!Number.isFinite(end)||!speed.every(Number.isFinite)){setError("Enter finite affine time and velocity.");return;}
    setGeodesic(solveMathematicalSurfaceGeodesic(plan,point,speed,0,end,
      {method,continuePeriodic,stepSize:Math.abs(end)/100||.01,maxSteps:512,maxAttempts:1024,maxEvaluations:4096,maxWork:1000000,stabilityCheck:false}));
  };
  const selected=geodesic?.trajectory[pathIndex];
  return <div data-testid="native-intrinsic-prepared" style={{display:"grid",gap:6}}>
    <p role="status">{connection.status} · {connection.reason} · {connection.method}</p>
    <small>Chart ({u}, {v}) at {vector(point)}. Intrinsic quantities do not depend on normal orientation.</small>
    {connection.christoffel&&<section aria-label="Christoffel symbols">
      <strong>Christoffel symbols Γᵏᵢⱼ</strong>
      {connection.christoffel.map((g,k)=><div key={k}>Upper index {axes[k]}<Matrix label={"Christoffel "+axes[k]} matrix={g}/></div>)}
      <small>Metric compatibility residual: {format(connection.metricCompatibilityResidual)} · torsion residual: {format(connection.torsionResidual)}</small>
    </section>}
    <fieldset style={{minWidth:0}}>
      <legend>Intrinsic field (forward AD)</legend>
      <label>Field type <select value={kind} onChange={e=>{setKind(e.target.value==="scalar"?"scalar":"vector");setResult(null);setError(null);}}>
        <option value="scalar">Scalar f</option><option value="vector">Contravariant tangent vector V</option>
      </select></label>
      {kind==="scalar"?<label>f({u}, {v}) <input value={scalar} onChange={e=>{setScalar(e.target.value);setResult(null);}}/></label>:
        components.map((s,i)=><label key={i}>V^{axes[i]} <input value={s} onChange={e=>{setComponents(components.map((x,j)=>j===i?e.target.value:x));setResult(null);}}/></label>)}
      <button type="button" onClick={evaluate}>Analyze intrinsic field</button>
      {result&&<IntrinsicFieldResults r={result}/>}
    </fieldset>
    <fieldset style={{minWidth:0}}>
      <legend>Geodesic initial-value problem</legend>
      <small>Initial point is the inspected chart point. Parameter velocity, not ambient velocity; no automatic chart transitions.</small>
      {velocity.map((s,i)=><label key={i}>d{axes[i]}/dt <input type="number" step="any" value={s} onChange={e=>{setVelocity(velocity.map((x,j)=>j===i?e.target.value:x));setGeodesic(null);}}/></label>)}
      <label>Affine end time <input type="number" step="any" value={duration} onChange={e=>{setDuration(e.target.value);setGeodesic(null);}}/></label>
      <label>Integrator <select value={method} onChange={e=>{setMethod(e.target.value as MathematicalOdeMethod);setGeodesic(null);}}>
        <option value="adaptive-rk4">Adaptive RK4</option><option value="rk4">RK4</option><option value="euler">Euler</option>
      </select></label>
      {plan.axes.some(a=>a.periodic&&a.includeMin)&&<label><input type="checkbox" checked={continuePeriodic}
        onChange={e=>{setPeriodic(e.target.checked);setGeodesic(null);}}/> Continue across checked periodic seams</label>}
      <button type="button" onClick={integrate}>Integrate geodesic</button>
      {geodesic&&<section data-testid="native-geodesic-result" data-status={geodesic.status}>
        <p role="status">{geodesic.status} · {geodesic.reason}</p>
        <div>Accepted points: {geodesic.trajectory.length} · rejected steps: {geodesic.ode.rejectedSteps}</div>
        <div>Initial speed {format(geodesic.initialSpeed)} · maximum absolute speed drift {format(geodesic.maxAbsoluteSpeedDrift)}</div>
        <div>Maximum relative speed drift: {format(geodesic.maxRelativeSpeedDrift)}</div>
        <div>Final ambient point: {vector(geodesic.trajectory.at(-1)?.position??null)}</div>
        {selected?.turns&&<div>Signed turns {vector(selected.turns)}</div>}
        {selected&&<><label>Inspect path point <input type="range" min={0} max={Math.max(0,geodesic.trajectory.length-1)} value={pathIndex}
          onChange={e=>setPathIndex(Number(e.target.value))}/></label>
          <div>t = {format(selected.time)} · chart {vector(selected.parameters)} · position {vector(selected.position)} · velocity {vector(selected.velocity)}</div></>}
        <small>{geodesic.ode.evaluations} RHS evaluations · {geodesic.ode.work} work. Local IVP, not shortest-path certification.</small>
      </section>}
    </fieldset>
    {error&&<p role="alert">{error}</p>}
  </div>;
}
/** Lazy surface-connected D05 controls. Committed parametric plan and point are read-only. */
export function NativeSurfaceIntrinsicInspector({differential,plan}:{differential:ParametricDifferentialResult;plan:ParametricDifferentialPlan}){
  const [opened,setOpened]=useState(false);
  return <details data-testid="native-surface-intrinsic-inspector" onToggle={e=>{if(e.currentTarget.open)setOpened(true);}}>
    <summary>Intrinsic differential operators (MK-D05)</summary>
    {opened&&<PreparedInspector key={JSON.stringify([plan.source,differential.parameters,differential.method])} plan={plan} differential={differential}/>}
  </details>;
}
