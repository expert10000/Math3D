import {useState} from "react";
import type {MathematicalSurfaceOrientationSign,ParametricDifferentialPlan,ParametricDerivativeMethod} from "@math3d/core";
import {compareNativeSurfaceMeshCurvature,compareNativeSurfaceMeshRefinement,type NativeCurvatureComparisonResult,
  type NativeCurvatureRefinementStudy} from "../surfaceAnalysis/nativeSurfaceCurvatureComparison";

const format=(v:number|null)=>v===null?"Unavailable":Number(v.toPrecision(6)).toString();
type Field="K"|"H";
const color=(error:number|null,range:number)=>error===null?"#9ca3af":error===0?"#f1f5f9":
  error<0?"rgba(37,99,235,"+String(.12+.88*Math.min(1,Math.abs(error)/Math.max(Number.MIN_VALUE,range)))+")":
    "rgba(220,38,38,"+String(.12+.88*Math.min(1,Math.abs(error)/Math.max(Number.MIN_VALUE,range)))+")";

export function NativeSurfaceCurvatureComparisonPanel({plan,method,orientationSign}:{
  plan:ParametricDifferentialPlan;method:ParametricDerivativeMethod;orientationSign:MathematicalSurfaceOrientationSign;
}){
  const [side,setSide]=useState(17),[field,setField]=useState<Field>("K"),[selected,setSelected]=useState<number|null>(null);
  const [result,setResult]=useState<NativeCurvatureComparisonResult|null>(null);
  const [study,setStudy]=useState<NativeCurvatureRefinementStudy|null>(null);
  const settings={method,maxWork:1000000,maxEvaluations:65536};
  const run=()=>{setStudy(null);setSelected(null);setResult(compareNativeSurfaceMeshCurvature(plan,side,settings,orientationSign,{deadlineMs:Date.now()+2000}));};
  const refine=()=>{const value=compareNativeSurfaceMeshRefinement(plan,settings,orientationSign,{deadlineMs:Date.now()+2000});setStudy(value);setSelected(null);setResult(value.fine??value.coarse);};
  const selectedCell=result&&selected!==null?result.cells[selected]:undefined;
  const max=result?.[field]?.maxAbsolute??0;
  return <details data-testid="native-surface-curvature-comparison" style={{border:"1px solid #94a3b8",borderRadius:6,padding:6}}>
    <summary>Compare with discrete mesh curvature</summary>
    <div style={{display:"grid",gap:6}}>
      <small>Open chart triangulation from the same formulas. Compare only corresponding interior vertices; normal signs are aligned.</small>
      <label>Chart vertices per axis <select aria-label="Curvature comparison resolution" value={side} onChange={e=>{setSide(Number(e.target.value));setSelected(null);setStudy(null);setResult(null);}}>
        {[9,17,33].map(n=><option key={n} value={n}>{n} × {n}</option>)}
      </select></label>
      <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
        <button type="button" onClick={run}>Compare mesh</button>
        <button type="button" onClick={refine}>Refinement study (9 → 17)</button>
      </div>
      {result&&<>
        <div role="status" data-testid="native-curvature-comparison-result">
          <strong>{result.status}</strong> · {result.reason}<br/>
          Compared {result.compared}/{result.expectedInterior} interior vertices · {result.vertexCount} vertices, {result.faceCount} faces<br/>
          <small>{result.estimator.method} · Float32 mesh · {result.evaluations} derivative evaluations</small>
        </div>
        {(["K","H"] as const).map(f=><div key={f}>{f}: RMSE {format(result[f]?.rmse??null)} · max |error| {format(result[f]?.maxAbsolute??null)} · bias {format(result[f]?.meanSigned??null)}</div>)}
        <label>Error field <select aria-label="Curvature error field" value={field} onChange={e=>setField(e.target.value as Field)}>
          <option value="K">Gaussian curvature K</option><option value="H">Mean curvature H (aligned)</option>
        </select></label>
        <small>Signed error = aligned discrete − native {field}; gray = not compared.</small>
        <div style={{display:"flex",justifyContent:"space-between"}}><span style={{color:"#2563eb"}}>{format(-max)}</span><span>0</span><span style={{color:"#dc2626"}}>+{format(max)}</span></div>
        <div aria-label={"Signed "+field+" parameter error map"} style={{display:"grid",gridTemplateColumns:"repeat("+Math.max(1,result.shape[1])+",minmax(0,1fr))",gap:1}}>
          {result.cells.map((c,i)=>{const error=field==="K"?c.errorK:c.errorH;
            return <button type="button" key={i} tabIndex={-1} aria-label={"Sample "+i+" "+c.status+" "+format(error)}
              aria-pressed={selected===i} title={"("+c.parameter.map(format).join(", ")+") "+c.status+" · "+format(error)}
              onClick={()=>setSelected(i)} style={{height:9,padding:0,minWidth:0,border:selected===i?"2px solid #111827":"1px solid #94a3b8",background:color(error,max)}}/>;})}
        </div>
        <label>Inspect sample <select aria-label="Curvature error sample" value={selected??""} onChange={e=>setSelected(e.target.value===""?null:Number(e.target.value))}>
          <option value="">Select a chart vertex</option>
          {result.cells.map((c,i)=><option key={i} value={i}>{i}: ({c.parameter.map(format).join(", ")}) · {c.status}</option>)}
        </select></label>
        {selectedCell&&<div data-testid="native-curvature-comparison-sample">
          {selectedCell.status} · mesh vertex {selectedCell.vertexIndex??"Unavailable"}<br/>
          K native {format(selectedCell.nativeK)} · mesh {format(selectedCell.meshK)} · error {format(selectedCell.errorK)}<br/>
          H native {format(selectedCell.nativeH)} · mesh aligned {format(selectedCell.meshHAligned)} · error {format(selectedCell.errorH)}<br/>
          <small>Normal dot {format(selectedCell.normalAlignment)} · position rounding {format(selectedCell.positionQuantization)} · mesh warning mask {selectedCell.meshWarnings??"Unavailable"}</small>
        </div>}
      </>}
      {study&&<section aria-label="Curvature refinement study">
        <strong>Common interior UV samples: {study.commonSamples}</strong>
        <div>Coarse → fine Gaussian RMSE: {format(study.coarseCommonK?.rmse??null)} → {format(study.fineCommonK?.rmse??null)}</div>
        <div>Coarse → fine mean RMSE: {format(study.coarseCommonH?.rmse??null)} → {format(study.fineCommonH?.rmse??null)}</div>
        <small>Observed estimator error; improvement is not guaranteed at every refinement.</small>
      </section>}
    </div>
  </details>;
}
