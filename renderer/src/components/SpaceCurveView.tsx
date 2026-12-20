import {useMemo,useState} from "react";
import {prepareNativeCurveStudy,prepareCurveDocumentDifferential,runLanguageCommand,type CurveDocument,type NativeSpaceCurve} from "@math3d/core";

export type CurveTarget=(doc:CurveDocument)=>void;
export function SpaceCurveView({plot,onOpen}:{plot:NativeSpaceCurve;onOpen?:CurveTarget}){
  const [angle,rotate]=useState(.6),[fraction,move]=useState(.25);
  const {min,max}=plot.document.source.domain;
  const samples=useMemo(()=>{
    const r=prepareCurveDocumentDifferential(plot.document);
    if(r.status!=="ready")return [];
    return Array.from({length:257},(_,i)=>r.plan.evaluate([min+(max-min)*i/256],{method:"automatic"}).position);
  },[plot]);
  const index=Math.round(256*fraction),point=samples[index];
  const [inspect,setInspect]=useState(false);
  const study=useMemo(()=>{
    if(!inspect)return null;
    try{return prepareNativeCurveStudy(plot.document).visit(min+(max-min)*fraction,{maxEvaluations:513});}
    catch(e){return String(e);}
  },[plot,inspect,min,max,fraction]);
  const fmt=(value:number|null)=>value===null?"unavailable":value.toPrecision(6);
  const scale=100/Math.max(1e-10,...samples.map(p=>p?Math.hypot(...p):0));
  const project=([x,y,z]:readonly number[])=>[145+scale*(x*Math.cos(angle)-y*Math.sin(angle)),
    115-scale*(.8*z-.6*(x*Math.sin(angle)+y*Math.cos(angle)))];
  return <section aria-label="Space curve">
    <svg viewBox="0 0 290 230" role="img" aria-label="Rotatable 3D curve preview" style={{width:"100%",maxHeight:280}}>
      <path d={samples.map((p,i)=>p?(samples[i-1]?"L":"M")+project(p).join(" "):"").join(" ")} fill="none" stroke="currentColor" strokeWidth="2"/>
      {point&&<circle cx={project(point)[0]} cy={project(point)[1]} r="4" fill="#ed8730"/>}
    </svg>
    <label>Rotate <input type="range" min="0" max={2*Math.PI} step=".01" value={angle} onChange={e=>rotate(+e.target.value)}/></label>
    <label>Visit <input type="range" min="0" max="1" step={1/256} value={fraction} onChange={e=>move(+e.target.value)}/></label>
    <output>t = {(min+(max-min)*fraction).toPrecision(6)} · {point?point.map(x=>+x.toPrecision(6)).join(", "):"undefined"}</output>
    <details onToggle={event=>setInspect(event.currentTarget.open)}>
      <summary>Speed, distance and Frenet frame</summary>
      {typeof study==="string"?<p>{study}</p>:study&&<>
        <p>Speed {fmt(study.speed)} · Curvature {fmt(study.curvature)} · Torsion {fmt(study.torsion)}</p>
        <p>Distance from start {study.cumulative.status==="complete"?"≈ "+fmt(study.cumulative.value):"incomplete · "+study.cumulative.reason}
          {" · "}tolerance {study.cumulative.tolerance} · {study.cumulative.evaluations} evaluations</p>
        <p>{study.frameMethod}{study.torsionMethod&&" · torsion from "+study.torsionMethod}</p>
        {[study.tangent,study.normal,study.binormal].map((v,i)=>
          <div key={i}>{["T","N","B"][i]} = {v?[v.x,v.y,v.z].map(fmt).join(", "):"unavailable"}</div>)}
      </>}
    </details>
    {onOpen&&<button type="button" disabled={!samples.some(Boolean)} onClick={()=>onOpen(plot.document)}>Open in Curves</button>}
  </section>;
}

/** A local graphics cell is kept separate from polynomial dependencies and exports. */
export function SpaceCurveCell({onOpen}:{onOpen?:CurveTarget}){
  const [source,edit]=useState("ParametricPlot3D[{Cos[t],Sin[t],t},{t,0,2 Pi}]");
  const [plot,show]=useState<NativeSpaceCurve>(),[error,warn]=useState("");
  return <details><summary>3D curve scratch cell</summary>
    <p>Open the result in Curves to save it. Polynomial notebook exports omit this preview.</p>
    <input aria-label="Space curve command" maxLength={1024} value={source} onChange={e=>{edit(e.target.value);show(undefined);warn("");}}/>
    <button type="button" onClick={()=>{
      try{
        const result=runLanguageCommand(source);
        if(!result||typeof result!=="object"||!("kind" in result)||result.kind!=="SpaceCurve")throw Error("Use ParametricPlot3D with one iterator.");
        show(result);
      }catch(e){warn(String(e));}
    }}>Run curve cell</button>
    {error&&<p role="alert">{error}</p>}
    {plot&&<SpaceCurveView plot={plot} onOpen={onOpen}/>}
  </details>;
}
