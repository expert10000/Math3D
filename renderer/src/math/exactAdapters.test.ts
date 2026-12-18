import {it,expect} from "vitest";
import {integerDerivativeAdapter as derivative,integerSlopeAdapter as slope,
  moduleScientificOperationBindings as bindings,mathematicalPolynomialFromAst} from "@math3d/core";
import {validRequest} from "@math3d/core/mathExecution";
it("preserves the two derivative output contracts and validates the portable request",async()=>{
  const coefficients=[1,-4,0,1], d=derivative(coefficients);
  expect(d.result).toEqual({coefficients:[-4,0,3]});
  expect(d.request.rows).toEqual([["1","-4","0","1"]]);
  expect(validRequest("wolfram",d.request)).toBe(true);
  expect(mathematicalPolynomialFromAst(d.derivativeAst,"x","Q").polynomial).toEqual(d.derivative);
  expect(slope(coefficients,2)).toEqual({value:1,derivative:8});
  expect(await bindings["cas.differentiate.polynomial"].execute({coefficients})).toEqual(d.result);
  expect(await bindings["graph2d.derivative.polynomial"].execute({coefficients,at:2})).toEqual(slope(coefficients,2));
  expect(derivative([1,0,0]).request.rows).toEqual([["1"]]);
  expect(derivative([1,0,0]).result.coefficients).toEqual([0,0]);
  expect(derivative([3]).result.coefficients).toEqual([0]);
});
it("refuses lossy or over-degree bridges",()=>{
  for(const x of [[0.1],["2"],[1e7],[],[NaN],Array(14).fill(1),[1,,2]])expect(()=>derivative(x)).toThrow();
  expect(()=>slope(Array(10).fill(1),1)).toThrow();
  expect(()=>slope([1],0.25)).toThrow();
  expect(()=>slope([1,2,3],Number.MAX_SAFE_INTEGER)).toThrow();
});
