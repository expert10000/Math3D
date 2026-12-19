import {recordStudy} from "../kernel/studyHistory";
import {useState} from "react";
import {matrixStudy} from "../kernel/nativeExplorer";
import "./NativeExplorer.css";

export const fmt=(n:number)=>String(Number(n.toPrecision(7)));
export const list=(a:readonly number[])=>a.map(fmt).join(", ");
export function MatrixExplorer(){
  const [text,setText]=useState("1 2 3\n2 4 6\n0 0 1"),[tol,setTol]=useState("1e-10");
  const [r,setResult]=useState<ReturnType<typeof matrixStudy>>(),[error,setError]=useState("");
  return <details className="lab-card native-study"><summary>Matrix and SVD Explorer</summary>
    <form onChange={()=>{setResult(undefined);setError("");}} onSubmit={e=>{
      e.preventDefault();
      try{const result=matrixStudy(text,tol);setResult(result);recordStudy("Matrix SVD",{text,tol},result);}catch(e){setError(String(e));}
    }}>
      <label>Matrix · one row per line<textarea rows={4} maxLength={4096} value={text} spellCheck={false}
        onChange={e=>setText(e.target.value)}/></label>
      <label>Relative rank threshold<input type="number" step="any" min="1e-13" max=".999999" required value={tol}
        onChange={e=>setTol(e.target.value)}/></label>
      <button className="lab-run">Decompose matrix</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {r&&<section aria-live="polite">
      <h4>{r.rows} × {r.columns} · retained singular values</h4>
      {!r.numericalRank&&<p>No retained directions.</p>}
      {r.singularValues.map((s,i)=><details key={i}>
        <summary>σ{i+1} · {fmt(s)} <meter min={0} max={r.singularValues[0]} value={s}/></summary>
        <p>Left vector ({list(r.left[i])})</p><p>Right vector ({list(r.right[i])})</p>
      </details>)}
      <dl><dt>Exact rank over ℚ</dt><dd>{r.exactRank??"Unresolved"}</dd>
        <dt>Numerical rank</dt><dd>{r.numericalRank}</dd>
        <dt>Absolute cutoff</dt><dd>{fmt(r.absoluteThreshold)}</dd>
        <dt>Condition estimate κ₂</dt><dd>{r.conditionEstimate===null?"Rank deficient at cutoff":fmt(r.conditionEstimate)}</dd>
        <dt>Relative reconstruction error</dt><dd>{fmt(r.reconstructionResidual)}</dd>
        <dt>Orthogonality error</dt><dd>{fmt(r.orthogonalityResidual)}</dd></dl>
      {r.exactRank!==null&&r.exactRank!==r.numericalRank&&<p>Some exact directions fell below the numerical cutoff. Try a smaller threshold.</p>}
    </section>}
  </details>;
}

import {growth,oscillator,odeStudy} from "../kernel/nativeExplorer";
import {sampleOdeSegment} from "@math3d/core";

type Series={label:string;color:string;values:number[]};
function Trace({xs,series,marker,xLabel}:{xs:number[];series:Series[];marker?:number;xLabel:string}){
  const values=series.flatMap(s=>s.values),low=Math.min(...values),high=Math.max(...values);
  const left=Math.min(...xs),right=Math.max(...xs);
  const x=(t:number)=>48+390*(t-left)/(right-left||1),y=(v:number)=>159-140*(v-low)/(high-low||1);
  return <figure>
    <svg viewBox="0 0 456 195" role="img" aria-label={series.map(s=>s.label).join(" and ")+" against "+xLabel}>
      {[0,.5,1].map(f=><g key={f}><path stroke="currentColor" opacity=".19" d={"M48 "+(159-140*f)+"h390"}/>
        <text fill="currentColor" fontSize={10} x={44} textAnchor="end" y={162-140*f}>{(low+(high-low)*f).toPrecision(3)}</text></g>)}
      {series.map(s=><polyline key={s.label} fill="none" stroke={s.color} strokeWidth={2}
        points={s.values.map((v,i)=>x(xs[i])+","+y(v)).join(" ")}/>)}
      {marker!==undefined&&<path d={"M"+x(marker)+" 12V165"} stroke="#d97706" strokeWidth={2} strokeDasharray="4 3"/>}
      <g fill="currentColor" fontSize={11}><text x={48} y={179}>{fmt(left)}</text>
        <text x={438} y={179} textAnchor="end">{fmt(right)}</text><text x={230} y={179}>{xLabel}</text></g>
    </svg>
    <figcaption>{series.map(s=><span key={s.label} style={{borderBottom:"3px solid "+s.color,margin:6}}>{s.label}</span>)}</figcaption>
  </figure>;
}

export function OdeExplorer(){
  const [input,setInput]=useState(growth),[r,setResult]=useState<ReturnType<typeof odeStudy>>(),
    [error,setError]=useState(""),[index,setIndex]=useState(0);
  const edit=(change:Partial<typeof growth>)=>{setInput({...input,...change});setResult(undefined);setError("");};
  const points=r?.trajectory??[],current=points[index],adaptive=input.method==="adaptive-rk4";
  const segment=r?.segments?.[index];
  const fields={rhs:"y′ or y′ ; v′",initial:"Initial values",start:"Start t",end:"End t",step:"Initial step",tol:"Tolerance"};
  return <details className="lab-card native-study"><summary>ODE solver · Trajectories and events</summary>
    <div className="architecture-nav-actions">
      <button type="button" onClick={()=>edit(growth)}>Exponential growth</button>
      <button type="button" onClick={()=>edit(oscillator)}>Unit oscillator</button>
    </div>
    <p>Use t, y and optional v. Separate equations with a semicolon and initial values with a comma.</p>
    <form onSubmit={e=>{e.preventDefault();try{
      const result=odeStudy(input);setResult(result);
      recordStudy("ODE",input,{final:result.finalPoint,event:result.event,accepted:result.acceptedSteps,rejected:result.rejectedSteps,
        drift:result.maxEnergyDrift,reason:result.reason},result.status);setIndex(Math.max(0,result.trajectory.length-1));
    }catch(e){setError(String(e));}}}>
      <label>Integrator<select value={input.method} onChange={e=>edit({method:e.target.value as typeof input.method,level:""})}>
        <option value="adaptive-rk4">Adaptive RK4</option><option value="rk4">RK4</option><option value="euler">Euler</option>
      </select></label>
      {(Object.keys(fields) as (keyof typeof fields)[]).filter(k=>adaptive||k!=="tol").map(k=>
        <label key={k}>{fields[k]}<input maxLength={512} required value={input[k]} onChange={e=>edit({[k]:e.target.value})}/></label>)}
      {adaptive&&<><label>Stop at y (optional)<input type="number" step="any" value={input.level} onChange={e=>edit({level:e.target.value})}/></label>
        <label>Crossing<select value={input.direction} onChange={e=>edit({direction:Number(e.target.value) as -1|0|1})}>
          <option value={0}>Either</option><option value={1}>Rising</option><option value={-1}>Falling</option>
        </select></label></>}
      <button className="lab-run">Integrate trajectory</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {r&&<section aria-live="polite">
      <p>{r.status} · {r.reason} · {r.acceptedSteps} accepted · {r.rejectedSteps} rejected</p>
      {r.event&&<p>Terminal event at t = {r.event.time.toPrecision(12)} · bracket [{r.event.bracket.join(", ")}]</p>}
      {r.maxEnergyDrift!==undefined&&<p>Maximum energy drift {fmt(r.maxEnergyDrift)}</p>}
      {current&&<>
        <Trace xs={points.map(p=>p.time)} xLabel="t" marker={current.time}
          series={r.stateIds.map((label,i)=>({label,values:points.map(p=>p.state[i]),color:i?"#a078d5":"#099f94"}))}/>
        <label>Accepted sample<input type="range" min={0} max={points.length-1} value={index} onChange={e=>setIndex(Number(e.target.value))}/></label>
        <p>t = {fmt(current.time)} · state ({list(current.state)})</p>
        {segment&&<p>Interpolated midpoint ({list(sampleOdeSegment(segment,segment.from+(segment.to-segment.from)/2))})</p>}
      </>}
    </section>}
  </details>;
}

import {boxExample,optimizationStudy} from "../kernel/nativeExplorer";
export function OptimizationExplorer(){
  const [input,setInput]=useState(boxExample),[error,setError]=useState("");
  const [r,setResult]=useState<ReturnType<typeof optimizationStudy>>();
  function edit(changes:Partial<typeof boxExample>){setResult(undefined);setError("");setInput({...input,...changes});}
  const final=r?.finalPoint;
  const fields={objective:"Objective",initial:"Initial point",lower:"Lower bounds",upper:"Upper bounds",tolerance:"Gradient tolerance"};
  return <details className="lab-card native-study"><summary>Optimization Explorer · Box constraints</summary>
    <p>Use x, y, z in order. Separate coordinates with commas.</p>
    <div className="architecture-nav-actions">
      <button type="button" onClick={()=>edit(boxExample)}>Bounded minimum</button>
      <button type="button" onClick={()=>edit({...boxExample,objective:"(1-x)^2+100*(y-x^2)^2",initial:"-1.2,1",
        constrained:false,lower:"-2,-2",upper:"2,2"})}>Rosenbrock valley</button>
    </div>
    <form onSubmit={e=>{e.preventDefault();try{const result=optimizationStudy(input);setResult(result);recordStudy("Optimization",input,{final:result.finalPoint,reason:result.reason},result.status);}catch(e){setError(String(e));}}}>
      <label>Algorithm<select value={input.method} onChange={e=>edit({method:e.target.value as typeof input.method})}>
        <option value="safeguarded-newton">Safeguarded Newton</option><option value="gradient-descent">Gradient descent</option>
      </select></label>
      <label><input type="checkbox" checked={input.constrained} onChange={e=>edit({constrained:e.target.checked})}/> Apply box bounds</label>
      {(Object.keys(fields) as (keyof typeof fields)[]).filter(k=>input.constrained||k!=="lower"&&k!=="upper").map(k=>
        <label className={k==="objective"?"wide":""} key={k}>{fields[k]}<input maxLength={512} required value={input[k]}
          onChange={e=>edit({[k]:e.target.value})}/></label>)}
      <button className="lab-run">Minimize objective</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {r&&<p role="status">{r.status} · {r.reason}</p>}
    {r&&final&&<>
      <dl><dt>Final point</dt><dd>({list(final.point)})</dd><dt>Objective</dt><dd>{fmt(final.value)}</dd>
        <dt>Gradient norm</dt><dd>{fmt(final.gradientNorm)}</dd>
        {final.activeBounds&&<><dt>Projected norm</dt><dd>{fmt(final.projectedGradientNorm!)}</dd>
          <dt>Constraints</dt><dd>{final.activeBounds.map((v,i)=>r.variableIds[i]+" "+(v??"interior")).join(", ")}</dd>
          <dt>Feasible path</dt><dd>{r.trajectory.every(p=>p.feasible)?"Yes":"No"}</dd></>}
      </dl>
      {r.iterations>0&&<Trace xLabel="iteration" xs={r.trajectory.map(p=>p.iteration)}
        series={[{label:"Objective",color:"#099f94",values:r.trajectory.map(p=>p.value)}]}/>}
      <details><summary>Iteration history · {r.iterations} steps</summary><div className="ledger"><table>
        <thead><tr><th>Step</th><th>Point</th><th>Value</th><th>Residual</th><th>Backtracks</th></tr></thead>
        <tbody>{r.trajectory.map(p=><tr key={p.iteration}><td>{p.iteration}</td><td>{list(p.point)}</td>
          <td>{fmt(p.value)}</td><td>{fmt(p.projectedGradientNorm??p.gradientNorm)}</td><td>{p.backtracks}</td></tr>)}</tbody>
      </table></div></details>
    </>}
  </details>;
}
