import {useState} from "react";
import type {Graph2DDomain} from "@math3d/core";
import {graphStudy} from "../kernel/nativeGraph";

export function NativeGraphStudy({source,domain}:{source:string;domain:Graph2DDomain}){
  const [lo,setLo]=useState(String(domain.min)),[hi,setHi]=useState(String(domain.max));
  const [r,setResult]=useState<ReturnType<typeof graphStudy>>(),[error,setError]=useState("");
  return <details className="native-study"><summary>Native calculus · Signed area</summary>
    <form onChange={()=>{setResult(undefined);setError("");}} onSubmit={e=>{
      e.preventDefault();try{setResult(graphStudy(source,domain,lo,hi));}catch(e){setError(String(e));}
    }}>
      <label>From x<input required type="number" step="any" value={lo} onChange={e=>setLo(e.target.value)}/></label>
      <label>To x<input required type="number" step="any" value={hi} onChange={e=>setHi(e.target.value)}/></label>
      <button>Integrate selected function</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {r&&<section aria-live="polite">
      <p>Gauss–Kronrod 7/15 · {r.result.status} · {r.result.reason}</p>
      {r.result.estimate!==null&&<p>Signed integral {r.result.estimate.toPrecision(10)} · estimated error {r.result.estimatedError?.toExponential(3)}</p>}
      {r.canShade&&r.lines.length>1?<svg viewBox="0 0 340 177" role="img" aria-label="Signed area between the selected function and zero">
        <path d={"M"+r.lines[0][0]+" "+r.baseline+"L"+r.lines.join("L")+"V"+r.baseline+"Z"} fill="#0891b2" fillOpacity=".23"/>
        <path stroke="currentColor" opacity=".45" d={"M12 "+r.baseline+"H328"}/>
        <polyline points={r.lines.join(" ")} fill="none" stroke="#0891b2" strokeWidth="2"/>
        <g fill="currentColor" fontSize="12"><text x="12" y="169">{lo}</text><text x="328" y="169" textAnchor="end">{hi}</text></g>
      </svg>:<p>Shading withheld for unresolved or undersampled intervals.</p>}
      <details><summary>{r.result.panels.length} panels · {r.result.evaluations} evaluations</summary>
        <div className="ledger">{r.result.panels.slice(0,128).map((p,i)=><p key={i}>
          [{p.lower}, {p.upper}] · {p.estimate.toPrecision(6)} ± {p.error.toExponential(2)}</p>)}</div>
      </details>
    </section>}
  </details>;
}
