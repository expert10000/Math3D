import {it,expect} from "vitest";
import {scalarRankCases} from "@math3d/core";
import {normalizeOutput,parseOperation} from "./mathProviders";
import {verifyMath} from "./mathVerification";
import {executeMath,local,defaults} from "./mathRuntime";
import {createMathRunRecord} from "./mathRunRecord";
import {exportMathRunProject,openMathRunProject} from "./mathRunProject";
import {validRequest} from "@math3d/core/mathExecution";

const roots=[{lower:"-2",upper:"-1",multiplicity:1},{lower:"1",upper:"2",multiplicity:1}];
it("checks complete exact real and positive solution sets through the broker, then reopens offline",async()=>{
  for(const domain of ["real","positive"] as const){
    const request=parseOperation("x^2-2","solve",domain);
    const value={version:1,coefficients:["-2","0","1"],domain,roots,selected:domain==="real"?[0,1]:[1]};
    const run=await executeMath(request,{...defaults,provider:"wolfram",offline:false},
      {...local,wolfram:{available:true,version:"fixture"}},
      {run:async()=>value,cancel:async()=>{},probe:async()=>({available:true,version:"fixture"})},new AbortController().signal);
    expect(run.primary.evidence.check.status).toBe("proven");
    expect(run.primary.output.value).toEqual(value);
    const record=createMathRunRecord(run);
    expect(openMathRunProject(exportMathRunProject(record))).toEqual({kind:"run",record});
    for(const patch of [{roots:roots.slice(1)},{selected:[0]},{coefficients:["0","0","1"]},
      {roots:[roots[0],{...roots[1],multiplicity:2}]}])
      expect(()=>normalizeOutput(request,{...value,...patch})).toThrow();
  }
});
it("checks repeated roots and excludes zero from positive solutions",()=>{
  const request=parseOperation("x^2","solve","positive");
  const wire={version:1,coefficients:["0","0","1"],domain:"positive",
    roots:[{lower:"-1",upper:"1",multiplicity:2}],selected:[]};
  expect(verifyMath(request,normalizeOutput(request,wire)).status).toBe("proven");
  expect(()=>normalizeOutput(request,{...wire,selected:[0]})).toThrow();
});
it("rejects forged case splits, integrals, reduced matrices and inverse products",()=>{
  for(const [text,method,value] of [
    ["a*x=b","linearCases",scalarRankCases],["x^2","integral01","1/3"],
    ["1 2;2 4","rowReduce",[["1","2"],["0","0"]]],
    ["2 1;1 2","inverse",[["2/3","-1/3"],["-1/3","2/3"]]]
  ] as const){
    const request=parseOperation(text,method,"real");
    expect(verifyMath(request,normalizeOutput(request,value)).status).toBe("proven");
    expect(()=>normalizeOutput(request,[["1","0"],["0","1"]])).toThrow();
  }
  expect(validRequest("wolfram",{method:"linearCases",domain:"real",rows:[["1"]]})).toBe(false);
  expect(()=>parseOperation("a*x=b;1","linearCases","real")).toThrow();
});
it("distinguishes an empty real set from an omitted real root",()=>{
  const request=parseOperation("x^2+1","solve","real");
  const wire={version:1,domain:"real",coefficients:["1","0","1"],roots:[],selected:[]};
  expect(verifyMath(request,normalizeOutput(request,wire)).status).toBe("proven");
  expect(()=>normalizeOutput(parseOperation("x^2-1","solve","real"),{...wire,coefficients:["-1","0","1"]})).toThrow();
});
