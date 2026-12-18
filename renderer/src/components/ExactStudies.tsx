import {useState} from "react";
import {expandSparsePolynomial,isolateRealRoots,localMathematicalSeries,makeExactRational,
  mathematicalPolynomialFromAst,parseMathematicalExpression,verifyRealRootSet,type MonomialOrder} from "@math3d/core";
import {exactText} from "../kernel/rationalStudy";

const examples={expand:"(x+y)^3",roots:"(x-1)^2*(x^2-2)",series:"sin(x)/x"};
export function ExactStudies(){
  const [mode,setMode]=useState<keyof typeof examples>("expand"),[text,setText]=useState(examples.expand);
  const [order,setOrder]=useState<MonomialOrder>("lex"),[at,setAt]=useState("0"),[message,setMessage]=useState("");
  function run(){
    try {
      const ids=mode==="expand"?["x","y"]:["x"];
      const parsed=parseMathematicalExpression(text,ids.map(id=>({id,name:id})));
      if(!parsed.ok)throw Error(parsed.diagnostic.message);
      if(mode==="expand"){
        const p=expandSparsePolynomial(parsed.ast,ids,order);
        if(p.status!=="complete")throw Error(p.reason);
        setMessage(p.terms.map(t=>[exactText(t.coefficient),...t.powers.map((n,i)=>n?ids[i]+(n>1?"^"+n:""):"")]
          .filter(Boolean).join(" · ")).join(" + ").replaceAll("+ -","− ")||"0");
      }else if(mode==="roots"){
        const p=mathematicalPolynomialFromAst(parsed.ast,"x","Q");
        if(!p.polynomial)throw Error(p.message);
        const result=isolateRealRoots(p.polynomial);
        if(result.status!=="complete")throw Error(result.reason);
        if(!verifyRealRootSet(p.polynomial,result.roots))throw Error("Root set verification failed.");
        setMessage(["Distinct real roots · "+result.total,...result.roots.map(({root:r,multiplicity:m})=>
          "("+exactText(r.lower)+", "+exactText(r.upper)+") · multiplicity "+m)].join("\n"));
      }else{
        if(!/^-?\d+(?:\/[1-9]\d*)?$/.test(at))throw Error("Enter an integer or rational expansion point.");
        const [n,d="1"]=at.split("/");
        const s=localMathematicalSeries(parsed.ast,"x",makeExactRational(n,d));
        if(s.status!=="complete")throw Error(s.reason);
        const show=(v:typeof s.left)=>v.kind==="finite"?exactText(v.value):v.sign>0?"+∞":"−∞";
        setMessage("Left "+show(s.left)+" · Right "+show(s.right)+(s.validity.excluded?" · point excluded":"")+
          "\nh = x − ("+at+") near h = 0\n"+(s.terms.map(t=>exactText(t.coefficient)+" · h^"+t.power).join(" + ").replaceAll("+ -","− ")||"0")+
          (s.remainderOrder===null?"":" + O(h^"+s.remainderOrder+")"));
      }
    }catch(error){setMessage((error as Error).message);}
  }
  return <details className="lab-card"><summary>Native exact studies</summary>
    <label>Study<select value={mode} onChange={e=>{
      const next=e.target.value as keyof typeof examples;setMode(next);setText(examples[next]);setMessage("");
    }}><option value="expand">Expand in x, y</option><option value="roots">All real roots</option>
      <option value="series">One-sided limits and local series</option></select></label>
    <label>Expression<input value={text} maxLength={1024} onChange={e=>{setText(e.target.value);setMessage("");}}/></label>
    {mode==="expand"&&<label>Term order<select value={order} onChange={e=>{setOrder(e.target.value as MonomialOrder);setMessage("");}}>
      <option value="lex">Lexicographic</option><option value="graded-lex">Graded lexicographic</option></select></label>}
    {mode==="series"&&<><label>Expansion point<input value={at} maxLength={64} onChange={e=>{setAt(e.target.value);setMessage("");}}/></label>
      <p>Rational functions at rational points. At zero also try sin(x)/x or cos(x).</p></>}
    <button type="button" onClick={run}>Compute with Native</button>
    <pre className="architecture-json" role="status">{message}</pre>
  </details>;
}
