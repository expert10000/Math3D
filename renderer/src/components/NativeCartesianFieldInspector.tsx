import {useState} from "react";
import {prepareGraphDocumentField,prepareVectorField3DDocumentField,type MathematicalFieldDocumentAdapter} from "../../../packages/core/src/mathematicalFieldDocuments";
import {sampleMathematicalField,type MathematicalFieldPlan,type MathematicalFieldResult,type MathematicalFieldGrid} from "../../../packages/core/src/mathematicalFieldAnalysis";
import {buildMathematicalFieldSlicePreview} from "../../../packages/core/src/mathematicalFieldSlicePreview";
import type {Graph2DDocument} from "../../../packages/core/src/graph2dDocument";
import type {VectorField3DDocument} from "../../../packages/core/src/vectorField3DDocument";

const fmt=(x:unknown):string=>x===null?"Unavailable":Array.isArray(x)?x.map(fmt).join(" · "):typeof x==="number"?Number(x.toPrecision(7)).toString():String(x);
const fmtRows=(x:readonly (readonly number[])[]|null)=>x?x.map(r=>"["+fmt(r)+"]").join("  "):"Unavailable";
function FieldResults({result:r}:{result:MathematicalFieldResult}){
  return <div data-testid="native-cartesian-results">
    <p role="status">{r.status}: {r.reason} · forward AD · binary64</p>
    <dl><dt>Point</dt><dd>{fmt(r.point)}</dd><dt>Value</dt><dd>{fmt(r.value)}</dd>
      {r.kind==="scalar"?<><dt>Gradient</dt><dd>{fmt(r.gradient)}</dd><dt>Hessian</dt><dd>{fmtRows(r.hessian)}</dd>
        <dt>Laplacian</dt><dd>{fmt(r.laplacian)}</dd><dt>Curl of gradient</dt><dd>{fmt(r.curlOfGradient)}</dd></>:
        <><dt>Jacobian</dt><dd>{fmtRows(r.jacobian)}</dd><dt>Divergence</dt><dd>{fmt(r.divergence)}</dd>
        <dt>Curl {r.axes.length===2?"(z component)":""}</dt><dd>{fmt(r.curl)}</dd><dt>Conservative diagnostic</dt><dd>{r.conservativeDiagnostic} (local only)</dd></>}
      <dt>Directional derivative</dt><dd>{fmt(r.directionalDerivative)}</dd>
      <dt>Critical-point candidate</dt><dd>{r.criticalPoint? <>{r.criticalPoint.classification} · residual {fmt(r.criticalPoint.residual)} · {r.criticalPoint.reason}
        {r.criticalPoint.eigenvalues&&<div>Eigenvalues: {r.criticalPoint.eigenvalues.map(e=>fmt(e.real)+" + ("+fmt(e.imaginary)+")i").join("; ")}</div>}</>:"Unavailable"}</dd>
      <dt>Work</dt><dd>{r.evaluations} evaluations · {r.work} operations</dd></dl>
    {r.derivativeDiagnostic&&<p>{r.derivativeDiagnostic.message}</p>}
    {r.diagnostics.length>0&&<p>{r.diagnostics.join("; ")}</p>}
  </div>;
}
const colors={valid:"#287a59",partial:"#c68b28",undefined:"#bd4350","not-evaluated":"#8c929a"};
function FieldPreview({grid,select}:{grid:MathematicalFieldGrid;select:(index:number)=>void}){
  const p=buildMathematicalFieldSlicePreview(grid);
  if(!p)return <p>{grid.status}: {grid.reason}</p>;
  const xy=(v:readonly number[])=>[18+v[0]!*204,222-v[1]!*204] as const;
  return <div><p>{grid.status} · {grid.mask.filter(m=>m==="valid").length}/{grid.points.length} valid · {grid.conservativeDiagnostic}</p>
    <svg viewBox="0 0 240 248" role="img" aria-label="Cartesian field slice: validity mask, normalized projected arrows and zero contours" style={{width:"100%",maxWidth:320}}>
      <rect x={18} y={18} width={204} height={204} fill="none" stroke="currentColor" opacity={0.45}/>
      {p.cells.map(c=>{const [x,y]=xy(c.position);return <circle key={c.index} cx={x} cy={y} r={3.5} fill={colors[c.mask]}><title>{fmt(grid.points[c.index])}: {c.mask}</title></circle>;})}
      {p.contours.map((s,i)=>{const [x1,y1]=xy(s[0]),[x2,y2]=xy(s[1]);return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={2}/>;})}
      {p.glyphs.map(g=>{const [x,y]=xy(g.origin),[u,v]=xy([g.origin[0]+g.delta[0],g.origin[1]+g.delta[1]]),l=Math.hypot(u-x,v-y);
        if(l<1)return null;const a=(u-x)/l,b=(v-y)/l;return <g key={g.index} stroke="currentColor" strokeWidth={1.2}><line x1={x} y1={y} x2={u} y2={v}/><path fill="none" d={`M${u-3*a+2*b},${v-3*b-2*a} L${u},${v} L${u-3*a-2*b},${v-3*b+2*a}`}/></g>;})}
      <text x={224} y={237} fill="currentColor" fontSize={11}>{["x","y","z"][p.axes[0]]}</text>
      <text x={5} y={13} fill="currentColor" fontSize={11}>{["x","y","z"][p.axes[1]]}</text>
    </svg>
    <p>Green: valid · amber: partial · red: undefined · gray: not evaluated. Arrows use a preview-only scale; scalar contours approximate level zero.</p>
    <label>Inspect sample <select defaultValue="" onChange={e=>{if(e.target.value!=="")select(Number(e.target.value));}}><option value="" disabled>Choose point</option>{grid.points.map((point,i)=><option key={i} value={i}>{fmt(point)} — {grid.mask[i]}</option>)}</select></label>
  </div>;
}
function PreparedFieldInspector({plan,probePoint}:{plan:MathematicalFieldPlan;probePoint?:readonly number[]}){
  const [point,setPoint]=useState(()=>plan.axes.map(a=>String(a.min+(a.max-a.min)/2)));
  const [direction,setDirection]=useState<string[]>(()=>plan.axes.map((_,i)=>i===0?"1":"0"));
  const [fixed,setFixed]=useState(2);
  const [result,setResult]=useState<MathematicalFieldResult|null>(null);
  const [grid,setGrid]=useState<MathematicalFieldGrid|null>(null);
  const numeric=(values:string[])=>values.map(v=>v.trim()===""?NaN:Number(v));
  const updatePoint=(values:string[])=>{setPoint(values);setResult(null);setGrid(null);};
  const calculate=(values:string[])=>setResult(plan.evaluate(numeric(values),{direction:numeric(direction)}));
  const sample=()=>{setGrid(sampleMathematicalField(plan,plan.axes.map((_,i)=>plan.axes.length===3&&i===fixed?1:9),
    {maxEvaluations:81,maxWork:500000},plan.axes.map((_,i)=>plan.axes.length===3&&i===fixed?numeric(point)[i]!:null)));};
  return <div data-testid="native-cartesian-prepared">
    <p>Committed {plan.kind} field · revision {plan.source?.revision??"native"} · Cartesian axes {plan.axes.map(a=>a.id+" ("+a.unit+")").join(", ")}</p>
    <p>Component units: {plan.componentUnits.join(", ")}. Critical-point labels are residual-qualified local classifications, not a root search.</p>
    {plan.axes.map((a,i)=><div key={a.id}><label>{a.id} <input type="number" step="any" value={point[i]} onChange={e=>updatePoint(point.map((v,j)=>j===i?e.target.value:v))}/></label>
      <label>Direction {a.id} <input type="number" step="any" value={direction[i]} onChange={e=>{setDirection(direction.map((v,j)=>j===i?e.target.value:v));setResult(null);}}/></label></div>)}
    {probePoint?.length===plan.axes.length&&<button type="button" onClick={()=>{const values=probePoint.map(String);updatePoint(values);calculate(values);}}>Analyze workspace probe</button>}
    <button type="button" onClick={()=>calculate(point)}>Analyze point with native AD</button>
    {plan.axes.length===3&&<label>Fixed slice axis <select value={fixed} onChange={e=>{setFixed(Number(e.target.value));setGrid(null);}}>{plan.axes.map((a,i)=><option value={i} key={a.id}>{a.id}</option>)}</select></label>}
    <button type="button" onClick={sample}>Sample 9 × 9 {plan.axes.length===3?"slice":"field"}</button>
    {grid&&<FieldPreview grid={grid} select={i=>{setPoint(grid.points[i]!.map(String));setResult(grid.samples[i]??null);}}/>}
    {result&&<FieldResults result={result}/>}
  </div>;
}
/** Lazy opt-in: opening does not mutate document, activate an alternate evaluator, or persist results. */
export function NativeCartesianFieldInspector({prepare,probePoint}:{prepare:()=>MathematicalFieldDocumentAdapter;probePoint?:readonly number[]}){
  const [adapter,setAdapter]=useState<MathematicalFieldDocumentAdapter|null>(null);
  return <details data-testid="native-cartesian-field-inspector" onToggle={e=>{if(e.currentTarget.open&&!adapter)setAdapter(prepare());}}>
    <summary>Native Cartesian field analysis (MK-D04)</summary>
    {adapter?.status==="ready"?<PreparedFieldInspector plan={adapter.plan} probePoint={probePoint}/>:adapter?<p role="status">{adapter.status}: {adapter.reason}</p>:null}
  </details>;
}
export function GraphNativeCartesianFieldInspector({document,objectId,probePoint}:{document:Graph2DDocument;objectId:string;probePoint?:readonly number[]}){
  return <NativeCartesianFieldInspector key={JSON.stringify([document.identity.id,document.identity.revision,document.identity.structuralHash,objectId])}
    prepare={()=>prepareGraphDocumentField(document,objectId)} probePoint={probePoint}/>;
}
export function VectorNativeCartesianFieldInspector({document,probePoint}:{document:VectorField3DDocument;probePoint?:readonly number[]}){
  return <NativeCartesianFieldInspector key={JSON.stringify([document.identity.id,document.identity.revision,document.identity.structuralHash])}
    prepare={()=>prepareVectorField3DDocumentField(document)} probePoint={probePoint}/>;
}
