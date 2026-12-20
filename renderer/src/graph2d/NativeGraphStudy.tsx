import {recordStudy} from "../kernel/studyHistory";
import {useState} from "react";
import type {Graph2DDomain} from "@math3d/core";
import {graphStudy,graphRoots} from "../kernel/nativeGraph";

export function NativeGraphStudy({source,domain,initial=domain}:{source:string;domain:Graph2DDomain;initial?:{min:number;max:number}}){
  const [lo,setLo]=useState(String(initial.min)),[hi,setHi]=useState(String(initial.max));
  const [certificate,setCertificate]=useState<ReturnType<typeof graphRoots>>();
  const [r,setResult]=useState<ReturnType<typeof graphStudy>>(),[error,setError]=useState("");
  return <details className="native-study"><summary>Native calculus · Area and roots</summary>
    <form onChange={()=>{setResult(undefined);setCertificate(undefined);setError("");}} onSubmit={e=>{
      e.preventDefault();setError("");try{const s=graphStudy(source,domain,lo,hi);setResult(s);
        recordStudy("Graph integral",{source,domain,lo,hi},s.result,s.result.status);}catch(e){setError(String(e));}
    }}>
      <label>From x<input required type="number" step="any" value={lo} onChange={e=>setLo(e.target.value)}/></label>
      <label>To x<input required type="number" step="any" value={hi} onChange={e=>setHi(e.target.value)}/></label>
      <button>Integrate selected function</button>
      <button type="button" onClick={()=>{setError("");try{const s=graphRoots(source,domain,lo,hi);setCertificate(s);
        recordStudy("Graph roots",{source,domain,lo,hi},s,"certified");}
        catch(e){setError(String(e));}}}>Isolate polynomial roots</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {certificate&&<section aria-live="polite">
      <p>{certificate.method} · {certificate.roots.length} of {certificate.total} distinct real roots in range</p>
      <svg viewBox="0 0 340 62" role="img" aria-label="Certified roots on the selected interval">
        <path d="M12 30H328" stroke="currentColor"/>
        {certificate.roots.map((p,i)=>p.marker!==null&&<g key={i}>
          <circle cx={12+316*p.marker} cy={30} r={5} fill="#0f988c"/>
          <text x={12+316*p.marker} y={17} fill="currentColor" textAnchor="middle" fontSize="12">{i+1}</text>
        </g>)}
        <text x="12" y="53" fill="currentColor">{lo}</text><text x="328" y="53" textAnchor="end" fill="currentColor">{hi}</text>
      </svg>
      <ol>{certificate.roots.map((p,i)=><li key={i}>{p.exact?p.lower:"("+p.lower+", "+p.upper+")"}
        {" · multiplicity "+p.multiplicity}</li>)}</ol>
    </section>}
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
