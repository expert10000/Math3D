import { useState } from "react";
import { CurveSectionPanel } from "./CurveSectionPanel";
import { inspectPoint, pointReceipt, replayPoint } from "./implicitPoint";

export function ImplicitPointInspector({source}:{source:string}) {
  const [coords,setCoords]=useState(["0","0"]);
  const [message,setMessage]=useState("");
  const [x,y]=coords.map(s=>s.trim()?Number(s):NaN);
  function review() {
    try { return inspectPoint(source,x,y); }
    catch (e) { return e instanceof Error ? e.message : "Unavailable"; }
  }
  const point=review();
  function save() {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([pointReceipt(source,x,y)],{type:"application/json"}));
    link.download="implicit-point.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  return <details>
    <summary>Local curve geometry</summary>
    <p>Whole equation {source} = 0. Choose an integer point, including outside the plotted window.</p>
    {coords.map((v,i)=><label key={i}>{i?"y":"x"}{" "}
      <input type="number" step={1} min={-1000} max={1000} aria-label={"Point "+(i?"y":"x")}
        value={v} onChange={e=>{setMessage(""); setCoords(coords.map((c,k)=>k===i?e.target.value:c));}}/>
    </label>)}
    {typeof point==="string"?<p role="status">{point}</p>:<>
      <p><strong>{point.kind}</strong> · F = {point.residual}</p>
      {point.order>0 && <p>Multiplicity {point.order} · leading terms in u = x − ({x}), v = y − ({y})<br/>
        {point.cone.map(t=>"("+t.coefficient+") u^"+t.i+" v^"+t.j).join(" + ")}</p>}
      {"discriminant" in point && <p>Discriminant {point.discriminant}. A repeated tangent alone cannot distinguish a cusp from a tangency.</p>}
      {point.order>2 && <p>Direction solving is available through order two.</p>}
      {"lines" in point && point.lines.length>0 && <>
        <svg viewBox="-60 -60 120 120" width="160" role="img" aria-label="Local tangent directions">
          <path d="M-58 0H58 M0 -58V58" stroke="currentColor" opacity={0.45}/>
          {point.lines.map(({dx,dy,label},i)=>{
            const k=55/Math.hypot(dx,dy);
            return <line key={label} x1={-dx*k} y1={dy*k} x2={dx*k} y2={-dy*k}
              stroke={i?"#d97706":"#0891b2"} strokeWidth={2}><title>{label}</title></line>;
          })}
          <circle r={3} fill="currentColor"/>
        </svg>
        {point.lines.map(l=><div key={l.label}>Tangent · {l.label}</div>)}
      </>}
      {"curvature" in point && <p>Normal ∇F = ({point.gradient.join(", ")})<br/>
        {point.contact?"Tangent contact order "+point.contact:"Tangent is a line component"}<br/>
        Signed curvature along (−Fy, Fx) ≈ {point.curvature.toPrecision(6)}<br/>
        {point.center?"Osculating center ("+point.center.join(", ")+")":"No finite osculating circle"}</p>}
      <button type="button" onClick={save}>Save point evidence</button>
    </>}
    <label>Replay point evidence<input type="file" accept=".json" onChange={async e=>{
      const file=e.target.files?.[0];e.target.value="";
      if(!file)return;
      try {
        if(file.size>32768)throw Error("Point file too large.");
        const verified=replayPoint(await file.text(),source);
        setCoords([String(verified.x),String(verified.y)]);setMessage("Point verified");
      } catch(err){setMessage(String(err));}
    }}/></label>
    {message && <p role="status">{message}</p>}
    {typeof point!=="string" && <CurveSectionPanel key={JSON.stringify([source,x,y])} source={source} x={x} y={y}/>}
  </details>;
}
