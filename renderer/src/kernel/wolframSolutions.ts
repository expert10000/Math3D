import {addExact,canonicalJsonStringify as json,compareExact,createAlgebraicReal,createExactMathematicalMatrix,
  createMathematicalPolynomial,divideExact,makeExactInteger as I,makeExactRational as Q,requireBoundedMathData,
  rowReduceMathematicalMatrix,scalarRankCases,verifyRealRootSet,type MathematicalExactValue} from "@math3d/core";
import {rational,validRequest,type Request} from "@math3d/core/mathExecution";

function parse(s:string){
  if(!rational(s,128))throw Error("Expected a bounded rational.");
  const [a,b="1"]=s.split("/");
  return Q(a,b);
}
function format(x:MathematicalExactValue){
  return x.kind==="integer"?x.value:x.denominator==="1"?x.numerator:x.numerator+"/"+x.denominator;
}
type Isolator={lower:string;upper:string;multiplicity:number};
type SolutionSet={version:1;domain:"real"|"positive";coefficients:string[];roots:Isolator[];selected:number[]};
function checkedRoots(request:Request,raw:unknown){
  const wire=raw as SolutionSet;
  const coefficients=request.rows[0].map(x=>format(parse(x)));
  if(!Array.isArray(wire?.roots)||wire.roots.length>12)throw Error("Malformed root set.");
  const p=createMathematicalPolynomial({id:"x",name:"x"},"Q",coefficients.map((s,exponent)=>({exponent,coefficient:parse(s)})));
  const roots=wire.roots.map(r=>({root:createAlgebraicReal(p,parse(r.lower),parse(r.upper)),multiplicity:r.multiplicity}));
  if(!verifyRealRootSet(p,roots))throw Error("Incomplete or incorrect real root set.");
  const zero=I("0");
  const selected=roots.flatMap(({root},i)=>{
    if(request.domain==="real"||compareExact(root.lower,zero)>=0)return [i];
    if(compareExact(root.upper,zero)<=0||coefficients[0]==="0")return [];
    throw Error("Positive root needs a tighter isolator.");
  });
  const result:SolutionSet={version:1,domain:request.domain,coefficients,selected,
    roots:roots.map(({root,multiplicity})=>({lower:format(root.lower),upper:format(root.upper),multiplicity}))};
  if(json(wire)!==json(result))throw Error("Incorrect equation, condition or solution indices.");
  return result;
}
export function checkWolframResult(request:Request,raw:unknown){
  requireBoundedMathData(raw);
  if(!validRequest("wolfram",request))throw Error("Invalid Wolfram operation.");
  switch(request.method){
    case "solve":return {kind:"solution-set",value:checkedRoots(request,raw),
      detail:"All real isolators, multiplicities and selected zero-based indices checked by Sturm counts."};
    case "linearCases":{
      if(json(raw)!==json(scalarRankCases))throw Error("Expected all three conditional rank cases.");
      return {kind:"cases",value:scalarRankCases,detail:"The three real rank cases agree with Native."};
    }
    case "rowReduce":{
      const matrix=createExactMathematicalMatrix(request.rows.map(row=>row.map(parse)));
      const expected=rowReduceMathematicalMatrix(matrix).matrix?.values.map(row=>row.map(format));
      if(!expected||json(raw)!==json(expected))throw Error("Row reduction mismatch.");
      return {kind:"matrix",value:expected,detail:"Exact reduced row echelon forms agree."};
    }
    case "integral01":{
      const value=format(request.rows[0].reduce<MathematicalExactValue>((sum,c,i)=>
        addExact(sum,divideExact(parse(c),I(String(i+1)))),I("0")));
      if(raw!==value)throw Error("Definite integral mismatch.");
      return {kind:"rational",value,detail:"Exact sum of coefficients divided by their incremented powers on [0,1]."};
    }
    default:throw Error("Unknown exact profile.");
  }
}
