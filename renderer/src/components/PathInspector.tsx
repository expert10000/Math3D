import {useState} from "react"
import {surfacePathStudy,type PathRequest,type SurfaceDocument} from "@math3d/core"
type Run=ReturnType<typeof surfacePathStudy>
const fmt=(x:number|null)=>x===null?"—":String(+x.toPrecision(6))
export function PathInspector({document,point,angle}:{document:SurfaceDocument;point:PathRequest["point"];angle:number}){
 const [length,setLength]=useState("0.75"),[steps,setSteps]=useState<PathRequest["steps"]>(16)
 const [run,setRun]=useState<Run>(),[error,warn]=useState("")
 function clear(){setRun(undefined);warn("")}
 function solve(){clear();try{setRun(surfacePathStudy(document,{point,angle,length:Number(length),steps}))}catch(e){warn(String(e))}}
 return <details><summary>Geodesic and parallel transport</summary>
 <p>Start at the linked probe in the selected tangent direction. Length uses surface units.</p>
 <div className="sms-row">
 <label>Path length<input type="number" min="0.001" max="50" step="any" value={length} onChange={e=>{clear();setLength(e.target.value)}}/></label>
 <label>RK4 intervals<select value={steps} onChange={e=>{clear();setSteps(Number(e.target.value) as PathRequest["steps"])}}>{[8,16,32,64].map(n=><option key={n}>{n}</option>)}</select></label>
 <button type="button" onClick={solve}>Trace geodesic</button></div>
 {error&&<p role="alert">{error}</p>}
 {run&&<section aria-label="Path result"><p>{run.fine.status} · {run.fine.reason} · {run.fine.trajectory.length} accepted points</p>
 </section>}
 </details>
}
