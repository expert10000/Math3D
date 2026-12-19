import {recordStudy} from "../kernel/studyHistory";
import { useState } from "react";
import { checkMathematicalCertificate, quotientCertificate, formatMathematicalExpression as show, mathematicalPolynomialToAst, reopenRationalForm, type RationalForm } from "@math3d/core";
import { exactText, rationalPlot, rationalStudy } from "../kernel/rationalStudy";

export function RationalStudy({text,bounds}:{text:string;bounds?:{min:number;max:number}}) {
  const [form,setForm]=useState<RationalForm>();
  const [message,setMessage]=useState("");
  const plot=form && rationalPlot(form,bounds?.min,bounds?.max);
  function load(read:()=>RationalForm) {
    try {
      const next=read();
      const status=checkMathematicalCertificate({kind:"quotient",source:next.source,variableId:next.variableId},quotientCertificate(next));
      if(status!=="verified") throw Error("Exact cancellation check "+status);
      recordStudy("Rational simplification",next.source,next,status);setForm(next); setMessage("");
    }
    catch(error) { setForm(undefined); setMessage((error as Error).message); }
  }
  return <details className="lab-card">
    <summary>Exact rational functions</summary>
    <p>One quotient over Q[x], up to degree 32. Try (x^2-1)/(x-1).</p>
    <button type="button" onClick={()=>load(()=>rationalStudy(text))}>Reduce and check exclusions</button>
    {!bounds && <label>Reopen rational study <input type="file" accept=".json" onChange={async e=>{
      const file=e.target.files?.[0];
      if (!file) return;
      setForm(undefined);
      if (file.size>262144) return setMessage("File too large.");
      try {const raw=await file.text();load(()=>reopenRationalForm(raw));}
      catch { setMessage("Could not read the file."); }
    }}/></label>}
    {message && <p role="alert">{message}</p>}
    {form && <>
      <p>{show(form.source)} → <strong>{show(form.expression)}</strong></p>
      <p>Checked cancellation · required throughout · {show(mathematicalPolynomialToAst(form.exclusion))} ≠ 0</p>
      {form.points.map(p=><p key={exactText(p.x)}>{p.limit===null?"Pole":"Hole"} at x = {exactText(p.x)}
        {p.limit!==null && " · limit "+exactText(p.limit)}</p>)}
      {plot ? <svg viewBox="0 0 400 180" role="img" aria-label="Reduced curve with open circles at excluded points">
        <path d={`M14 ${plot.axis}H386`} stroke="currentColor" opacity=".3"/>
        <path d={plot.path} fill="none" stroke="currentColor" strokeWidth="2"/>
        {plot.holes.map(h=><circle key={h.at} cx={h.x} cy={h.y} r="5" stroke="currentColor" strokeWidth="2" fill="Canvas"/>)}
        <g fontSize="11" fill="currentColor"><text x="10" y="175">{bounds?.min??-3}</text><text x="365" y="175">{bounds?.max??3}</text></g>
      </svg>:<p>Preview unavailable until all excluded points can be plotted safely.</p>}
      <a download="rational-study.json" href={"data:application/json,"+encodeURIComponent(JSON.stringify(form))}>Export rational study</a>
    </>}
  </details>;
}
