import {it,expect} from "vitest";
import {makeExactInteger as I, readWolframValues, reopenWolframValues, structuralHash} from "@math3d/core";
import {compareWolframValues, nativeComparisonValues} from "./wolframComparison";

const roundtrip=(values:unknown)=>reopenWolframValues(JSON.stringify({version:1,provider:"wolfram",values})).values;
it("reopens all eight comparison fixtures and catches swapped roots and lost conditions",()=>{
  const data=nativeComparisonValues();
  expect(compareWolframValues(data).checked).toHaveLength(8);
  expect(roundtrip(data.values)).toEqual(data.values);
  const {positive,branch}=data.values;
  expect(()=>compareWolframValues({...data,values:{...data.values,negative:positive}})).toThrow();
  expect(()=>compareWolframValues({...data,values:{...data.values,branch:{...branch,conditions:[]}}})).toThrow();
});
it("keeps precise, complex, unevaluated, exceptional and display-only data separate",()=>{
  const metadata={format:"InputForm",providerVersion:"15",display:"Unknown[x]"};
  const values={real:{kind:"decimal",value:"1.234567890123456789012345",precision:25,accuracy:24},
    complex:{kind:"complex",real:I("1"),imaginary:I("-1")},
    missing:{kind:"missing"},infinity:{kind:"infinity",sign:1},indeterminate:{kind:"indeterminate"},
    integral:{kind:"unevaluated-integral",integrand:{schemaVersion:1,symbols:[{id:"x",name:"x"}],
      root:{kind:"symbol",id:"x"}},variableId:"x"},
    artifact:{kind:"artifact",...metadata,hash:structuralHash(metadata)}};
  expect(roundtrip(values)).toEqual(values);
  expect(()=>roundtrip({a:{...values.artifact,display:"Changed"}})).toThrow();
});
it("rejects unrecognized heads, undeclared symbols, conflicts, malformed shapes and unbounded trees",()=>{
  const x={kind:"symbol",id:"x"};
  const expr=(root:unknown,conditions:unknown[]=[])=>({kind:"expression",expression:{schemaVersion:1,
    symbols:[{id:"x",name:"x"}],root},conditions});
  const bound=(relation:string)=>({kind:"comparison",symbolId:"x",relation,value:I("0")});
  for(const a of [expr({kind:"call",name:"Run",args:[x]}),expr({...x,id:"y"}),expr(x,[bound("gt"),bound("le")]),
      {kind:"tensor",shape:[2,2],values:[I("2")]},{kind:"matrix",rows:[[I("1")],[]]},
      {kind:"rational",numerator:"2",denominator:"4"},Array(90).fill(0).reduce(v=>[v],0)]) {
    expect(()=>readWolframValues({version:1,provider:"wolfram",values:{a}})).toThrow();
  }
});
