import {it,expect} from "vitest";
import {localMathematicalSeries as expand,parseMathematicalExpression,makeExactInteger as I,
  makeExactRational as Q,compareExact} from "@math3d/core";
function study(text:string,point="0",through=4){
  const r=parseMathematicalExpression(text,[{id:"x",name:"x"}]);
  if(!r.ok)throw Error(r.diagnostic.message);
  const a=expand(r.ast,"x",I(point),through);
  if(a.status!=="complete")throw Error(a.reason);
  return a;
}
it("keeps excluded points and distinguishes pole sides",()=>{
  const sinc=study("sin(x)/x");
  expect(sinc.left).toEqual({kind:"finite",value:I("1")});
  expect(sinc.right).toEqual(sinc.left);
  expect(sinc.validity.excluded).toBe(true);
  const pole=study("1/x");
  expect(pole.left).toEqual({kind:"infinity",sign:-1});
  expect(pole.right).toEqual({kind:"infinity",sign:1});
  expect(pole.twoSided).toBe(false);
  expect(study("-1/(x-2)^2","2").left).toEqual({kind:"infinity",sign:-1});
  expect(study("(x^2-1)/(x-1)","1").validity.excluded).toBe(true);
});
it("reports the first omitted cosine order and exact translated coefficients",()=>{
  const c=study("cos(x)");
  expect(c.terms.map(t=>t.power)).toEqual([0,2,4]);
  expect(compareExact(c.terms[2].coefficient,Q("1","24"))).toBe(0);
  expect(c.remainderOrder).toBe(6);
  expect(study("sin(x)","0",0).remainderOrder).toBe(1);
  const g=study("1/x","1");
  expect(g.terms.map(t=>compareExact(t.coefficient,I("0")))).toEqual([1,-1,1,-1,1]);
  expect(()=>study("ln(x)")).toThrow();
});
