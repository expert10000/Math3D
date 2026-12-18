import {it,expect} from "vitest";
import {isolateRealRoots as solve,verifyRealRootSet as verify,compareAlgebraicToRational as cmp,
  makeExactInteger as I} from "@math3d/core";
import {rationalStudy} from "../kernel/rationalStudy";
const poly=(s:string)=>rationalStudy(s).numerator;
it("certifies all real roots and multiplicities independently of rational-only solving",()=>{
  const p=poly("(x-1)^2*(x^2-2)"),result=solve(p);
  if(result.status!=="complete")throw Error(result.reason);
  const {roots}=result;
  expect(roots.map(r=>r.multiplicity)).toEqual([1,2,1]);
  expect(roots.map(r=>cmp(r.root,I("1")))).toEqual([-1,0,1]);
  expect(verify(p,roots)).toBe(true);
  expect(verify(p,[roots[1]])).toBe(false);
  expect(verify(p,[roots[0],roots[0],roots[2]])).toBe(false);
  expect(verify(p,roots.map(r=>({...r,multiplicity:1})))).toBe(false);
  expect(solve(p,0).status).toBe("unsupported");
});
it("handles midpoint roots, repeated factors, empty sets and the zero polynomial",()=>{
  expect(solve(poly("x^3*(x^2-1)^2")).roots?.map(r=>r.multiplicity)).toEqual([2,3,2]);
  expect(solve(poly("x^2+1")).total).toBe(0);
  expect(solve(poly("5")).total).toBe(0);
  expect(solve(poly("0")).status).toBe("unsupported");
});
