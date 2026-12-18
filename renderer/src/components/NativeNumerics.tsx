import {recordStudy} from "../kernel/studyHistory";
import {precisionStudy} from "../kernel/nativeStudyPrecision";
import {useState} from "react";
import {certifyArithmeticRoot,exactMathematicalDecimal,integrateEmbedded,
  parseMathematicalExpression} from "@math3d/core";
import {exactText} from "../kernel/rationalStudy";

const examples={precision:"(x+1)-x",root:"x^2-2",integral:"sin(400*x)"};
export function NativeNumerics(){
  const [mode,setMode]=useState<keyof typeof examples>("precision");
  const [text,setText]=useState(examples.precision),[point,setPoint]=useState("10000000000000000");
  const [lo,setLo]=useState("1"),[hi,setHi]=useState("2"),[cuts,setCuts]=useState("");
  const [places,setPlaces]=useState("16"),[summary,setSummary]=useState(""),[detail,setDetail]=useState("");
  const [precision,setPrecision]=useState<ReturnType<typeof precisionStudy>>();
  function clear(){setPrecision(undefined);setSummary("");setDetail("");}
  function run(){
    clear();
    try{
      const p=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
      if(!p.ok)throw Error(p.diagnostic.message);
      const n=Number(places);
      if(mode==="precision"){
        const comparison=precisionStudy(text,point,n);
        recordStudy("Precision",{text,point,places:n},comparison);setPrecision(comparison);setSummary("Exact reference · "+comparison.reference);
      }else if(mode==="root"){
        const bracket={lower:exactMathematicalDecimal(lo),upper:exactMathematicalDecimal(hi)};
        const r=certifyArithmeticRoot(p.ast,"x",bracket,n);
        recordStudy("Root enclosure",{text,lo,hi,places:n},r,r.status);
        if(r.status==="unknown"){setSummary("Unknown · "+r.reason);return;}
        setSummary("Root enclosed in ["+exactText(r.bracket.lower)+", "+exactText(r.bracket.upper)+"]\n"+
          "Residual in ["+exactText(r.residual.lower)+", "+exactText(r.residual.upper)+"] · "+r.iterations+" bisections");
        setDetail(JSON.stringify(r,null,2));
      }else{
        if(!lo.trim()||!hi.trim())throw Error("Enter both bounds.");
        const breakpoints=cuts.trim()?cuts.trim().split(/[ ,]+/).map(Number):[];
        const r=integrateEmbedded({expression:p.ast,variable:"x",lower:Number(lo),upper:Number(hi),breakpoints});
        recordStudy("Quadrature",{text,lo,hi,breakpoints},r,r.status);
        setSummary([r.status+" · "+r.reason,r.estimate===null?"No complete estimate":
          "Estimate "+r.estimate+" · estimated error "+r.estimatedError,
          r.panels.length+" intervals · "+r.evaluations+" evaluations"].join("\n"));
        setDetail(JSON.stringify(r,null,2));
      }
    }catch(error){setSummary(String(error));}
  }
  return <details className="lab-card native-study"><summary>Precision, root enclosures and quadrature</summary>
    <form onChange={clear} onSubmit={e=>{e.preventDefault();run();}}>
      <label>Numerical study<select value={mode} onChange={e=>{
        const m=e.target.value as keyof typeof examples;
        setMode(m);setText(examples[m]);setLo(m==="root"?"1":"0");setHi(m==="root"?"2":"1");setCuts("");
      }}>
        <option value="precision">Arithmetic comparison</option><option value="root">Root enclosure</option>
        <option value="integral">Gauss–Kronrod 7/15</option>
      </select></label>
      <label>Expression in x<input value={text} maxLength={1024} onChange={e=>setText(e.target.value)}/></label>
      {mode==="precision"?<label>Exact decimal x<input value={point} maxLength={128} onChange={e=>setPoint(e.target.value)}/></label>:<>
        <label>Lower bound<input value={lo} maxLength={128} onChange={e=>setLo(e.target.value)}/></label>
        <label>Upper bound<input value={hi} maxLength={128} onChange={e=>setHi(e.target.value)}/></label>
      </>}
      {mode==="integral"?<label>Breakpoints, comma separated<input value={cuts} maxLength={512} onChange={e=>setCuts(e.target.value)}/></label>:
        <label>Decimal places<input type="number" min={1} max={mode==="root"?32:64} value={places} onChange={e=>setPlaces(e.target.value)}/></label>}
      <button type="submit">Run numerical study</button>
    </form>
    <pre className="architecture-json" role="status">{summary}</pre>
    {precision&&<>
      <h4>Error and precision inspector</h4>
      <p>Errors use exact fractions. Decimal operations round ties to even.</p>
      {precision.rows.map(row=><details key={row.label} open><summary>{row.label} · {row.value}</summary>
        <dl><dt>Absolute error</dt><dd>{row.absolute}</dd><dt>Relative error</dt><dd>{row.relative}</dd></dl>
      </details>)}
    </>}
    {detail&&<details><summary>Inspect numerical evidence</summary><pre className="architecture-json">{detail}</pre></details>}
  </details>;
}
