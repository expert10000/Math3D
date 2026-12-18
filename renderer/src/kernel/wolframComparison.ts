import { addExact, canonicalJsonStringify as json, checkMathematicalCertificate as check, compareExact,
  createAlgebraicReal, createExactMathematicalMatrix, createMathematicalAssumptions,
  integerDerivativeAdapter, invertMathematicalMatrix, makeExactInteger as I, makeExactRational as Q,
  normalizeRationalForm, parseMathematicalExpression, quotientCertificate, readWolframValues,
  reopenWolframValues, rewriteMathematicalWithAssumptions, type WolframValues } from "@math3d/core";

const ast=(text:string)=>{
  const result=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
  if(!result.ok)throw Error(result.diagnostic.message);
  return result.ast;
};
export function nativeComparisonValues():WolframValues {
  const polynomial=normalizeRationalForm(ast("x^2-2"),"x").numerator;
  const root=(lower:string,upper:string)=>createAlgebraicReal(polynomial,I(lower),I(upper));
  const matrix=createExactMathematicalMatrix([[I("2"),I("1")],[I("1"),I("2")]]);
  const inverse=invertMathematicalMatrix(matrix).inverse;
  if(!inverse)throw Error("Native inverse check failed.");
  const source=ast("sqrt(x^2)");
  const context=createMathematicalAssumptions(source,[{kind:"domain",symbolId:"x",domain:"real"}]);
  const branch=rewriteMathematicalWithAssumptions(source,context);
  const form=normalizeRationalForm(ast("(x^2-1)/(x-1)"),"x");
  if(check({kind:"quotient",source:form.source,variableId:"x"},quotientCertificate(form))!=="verified")
    throw Error("Native quotient certificate failed.");
  const derivative=integerDerivativeAdapter([1,-4,0,1]);
  return {version:1,provider:"wolfram",values:{
    half:addExact(Q("1","3"),Q("1","6")),large:Q(String(2n**80n+1n),"7"),
    negative:root("-2","-1"),positive:root("1","2"),inverse:{kind:"matrix",rows:inverse.values},
    branch:{kind:"expression",expression:branch.expression,conditions:context.assumptions},
    reduced:{kind:"expression",expression:form.expression,conditions:[
      {kind:"comparison",symbolId:"x",relation:"neq",value:I("1")}]},
    derivative:{kind:"tensor",shape:[3],values:derivative.result.coefficients.map(n=>I(String(n)))}
  }};
}

/** Fixed checks are deliberately separate from general receipt inspection. */
export function compareWolframValues(input:unknown) {
  const envelope=readWolframValues(input);
  const {values}=reopenWolframValues(json(envelope));
  const expected=nativeComparisonValues().values;
  if(Object.keys(values).length!==Object.keys(expected).length)throw Error("Unexpected Wolfram result count.");
  for(const [key,reference] of Object.entries(expected)) {
    const actual=values[key];
    let ok=!!actual && json(actual)===json(reference);
    if(reference.kind==="algebraic-real")
      ok=check({kind:"isolation",polynomial:reference.polynomial,lower:reference.lower,upper:reference.upper},
        {kind:"isolation",version:1,root:actual})==="verified";
    if(reference.kind==="matrix" && actual?.kind==="matrix")
      ok=actual.rows.length===reference.rows.length && actual.rows.every((row,i)=>
        row.length===reference.rows[i].length && row.every((x,j)=>compareExact(x,reference.rows[i][j])===0));
    if(!ok)throw Error("Wolfram and native results differ for "+key);
  }
  return {envelope,checked:Object.keys(expected)};
}
