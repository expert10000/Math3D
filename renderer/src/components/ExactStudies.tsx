import {recordStudy} from "../kernel/studyHistory";
import {useState} from "react";
import {checkedRealPrimitive,formatMathematicalExpression,mathematicalPolynomialToAst,
  solveTriangularSystem,scalarRankCases,solveScalarRankCase,makeExactInteger,expandSparsePolynomial,isolateRealRoots,localMathematicalSeries,makeExactRational,
  mathematicalPolynomialFromAst,parseMathematicalExpression,verifyRealRootSet,type MonomialOrder} from "@math3d/core";
import {exactText} from "../kernel/rationalStudy";

const examples={expand:"(x+y)^3",roots:"(x-1)^2*(x^2-2)",series:"sin(x)/x",primitive:"2*x*cos(x^2)",system:"x*(x^2-2)",rank:"3"};
export function ExactStudies(){
  const [mode,setMode]=useState<keyof typeof examples>("expand"),[text,setText]=useState(examples.expand);
  const [order,setOrder]=useState<MonomialOrder>("lex"),[at,setAt]=useState("0"),[message,setMessage]=useState("");
  const [second,setSecond]=useState("x*y-1"),[guard,setGuard]=useState(""),[rhs,setRhs]=useState("1");
  function run(){
    function publish(message:string){
      setMessage(message);recordStudy("Exact · "+mode,{text,order,at,second,guard,rhs},message);
    }
    try {
      if(mode==="rank"){
        const result=solveScalarRankCase(makeExactInteger(text),makeExactInteger(rhs));
        publish([result.status+("x" in result?" · x = "+exactText(result.x):""),
          ...scalarRankCases.map(c=>c.condition+" · rank "+c.rank+" · augmented rank "+c.augmentedRank+" · "+c.solution)].join("\n"));
        return;
      }
      const ids=mode==="expand"||mode==="system"?["x","y"]:["x"];
      const parsed=parseMathematicalExpression(text,ids.map(id=>({id,name:id})));
      if(!parsed.ok)throw Error(parsed.diagnostic.message);
      if(mode==="primitive"){
        const r=checkedRealPrimitive(parsed.ast,"x");
        if(r.status!=="verified")throw Error(r.reason);
        publish([r.rule,...r.intervals.map(i=>
          "("+(i.lower?exactText(i.lower):"−∞")+", "+(i.upper?exactText(i.upper):"+∞")+") · "+
          formatMathematicalExpression(r.expression)+" + "+i.constant)].join("\n"));
      }else if(mode==="system"){
        const parse=(expression:string)=>{
          const p=parseMathematicalExpression(expression,ids.map(id=>({id,name:id})));
          if(!p.ok)throw Error(p.diagnostic.message);
          return p.ast;
        };
        const solutions=solveTriangularSystem(parsed.ast,parse(second),guard.trim()?[parse(guard)]:[]);
        const show=(p:typeof solutions.constraints[number])=>formatMathematicalExpression(mathematicalPolynomialToAst(p));
        publish(solutions.fibres.map(f=>"x ∈ ("+exactText(f.x.lower)+", "+exactText(f.x.upper)+") · "+f.status+
          (f.y?" · y = ("+show(f.y.numerator)+")/("+show(f.y.denominator)+")":"")).join("\n")||"No real roots");
      }else if(mode==="expand"){
        const p=expandSparsePolynomial(parsed.ast,ids,order);
        if(p.status!=="complete")throw Error(p.reason);
        publish(p.terms.map(t=>[exactText(t.coefficient),...t.powers.map((n,i)=>n?ids[i]+(n>1?"^"+n:""):"")]
          .filter(Boolean).join(" · ")).join(" + ").replaceAll("+ -","− ")||"0");
      }else if(mode==="roots"){
        const p=mathematicalPolynomialFromAst(parsed.ast,"x","Q");
        if(!p.polynomial)throw Error(p.message);
        const result=isolateRealRoots(p.polynomial);
        if(result.status!=="complete")throw Error(result.reason);
        if(!verifyRealRootSet(p.polynomial,result.roots))throw Error("Root set verification failed.");
        publish(["Distinct real roots · "+result.total,...result.roots.map(({root:r,multiplicity:m})=>
          "("+exactText(r.lower)+", "+exactText(r.upper)+") · multiplicity "+m)].join("\n"));
      }else{
        if(!/^-?\d+(?:\/[1-9]\d*)?$/.test(at))throw Error("Enter an integer or rational expansion point.");
        const [n,d="1"]=at.split("/");
        const s=localMathematicalSeries(parsed.ast,"x",makeExactRational(n,d));
        if(s.status!=="complete")throw Error(s.reason);
        const show=(v:typeof s.left)=>v.kind==="finite"?exactText(v.value):v.sign>0?"+∞":"−∞";
        publish("Left "+show(s.left)+" · Right "+show(s.right)+(s.validity.excluded?" · point excluded":"")+
          "\nh = x − ("+at+") near h = 0\n"+(s.terms.map(t=>exactText(t.coefficient)+" · h^"+t.power).join(" + ").replaceAll("+ -","− ")||"0")+
          (s.remainderOrder===null?"":" + O(h^"+s.remainderOrder+")"));
      }
    }catch(error){setMessage((error as Error).message);}
  }
  return <details className="lab-card"><summary>Native exact studies</summary>
    <label>Study<select value={mode} onChange={e=>{
      const next=e.target.value as keyof typeof examples;setMode(next);setText(examples[next]);setMessage("");
    }}><option value="expand">Expand in x, y</option><option value="roots">All real roots</option>
      <option value="primitive">Real primitive by interval</option>
      <option value="system">Triangular system</option>
      <option value="rank">Rank cases · ax = b</option>
      <option value="series">One-sided limits and local series</option></select></label>
    <label>{mode==="rank"?"Integer a":mode==="system"?"First residual p(x) = 0":"Expression"}<input value={text} maxLength={1024} onChange={e=>{setText(e.target.value);setMessage("");}}/></label>
    {mode==="system"&&<>
      <label>Second residual A(x)y + B(x) = 0<input value={second} maxLength={1024} onChange={e=>{setSecond(e.target.value);setMessage("");}}/></label>
      <label>Optional guard g(x) ≠ 0<input value={guard} maxLength={1024} onChange={e=>{setGuard(e.target.value);setMessage("");}}/></label>
    </>}
    {mode==="rank"&&<label>Integer b<input value={rhs} maxLength={128} onChange={e=>{setRhs(e.target.value);setMessage("");}}/></label>}
    {mode==="expand"&&<label>Term order<select value={order} onChange={e=>{setOrder(e.target.value as MonomialOrder);setMessage("");}}>
      <option value="lex">Lexicographic</option><option value="graded-lex">Graded lexicographic</option></select></label>}
    {mode==="series"&&<><label>Expansion point<input value={at} maxLength={64} onChange={e=>{setAt(e.target.value);setMessage("");}}/></label>
      <p>Rational functions at rational points. At zero also try sin(x)/x or cos(x).</p></>}
    <button type="button" onClick={run}>Compute with Native</button>
    <pre className="architecture-json" role="status">{message}</pre>
  </details>;
}
