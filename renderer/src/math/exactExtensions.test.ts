import {describe,it,expect} from "vitest";
import {createAlgebraicReal as root, compareAlgebraicToRational as compare, equalAlgebraicReals as same,
  makeExactInteger as I, makeExactRational as Q, validateAlgebraicReal} from "@math3d/core";
import {rationalStudy} from "../kernel/rationalStudy";
const p=(text:string)=>rationalStudy(text).numerator;
describe("MK-N05 algebraic reals",()=>{
  it("isolates both signs and compares rational cuts exactly",()=>{
    const f=p("x^2-2"), plus=root(f,I("1"),I("2")), minus=root(f,I("-2"),I("-1"));
    expect(compare(plus,I("1"))).toBe(1);
    expect(compare(plus,I("2"))).toBe(-1);
    expect(compare(plus,Q("14142135623730951","10000000000000000"))).toBe(-1);
    expect(same(plus,minus)).toBe(false);
    expect(same(plus,root(p("(x^2-2)^2*(x+3)"),I("0"),I("2")))).toBe(true);
    expect(same(plus,root(p("x^2-3"),I("1"),I("2")))).toBe(false);
    expect(validateAlgebraicReal(JSON.parse(JSON.stringify(minus)))).toEqual(minus);
  });
  it("rejects ambiguous intervals, empty intervals and roots at endpoints",()=>{
    expect(()=>root(p("x^2-2"),I("-2"),I("2"))).toThrow();
    expect(()=>root(p("x^2+2"),I("-2"),I("2"))).toThrow();
    expect(()=>root(p("x-1"),I("1"),I("2"))).toThrow();
    expect(compare(root(p("(x-1)^2"),I("0"),I("2")),I("1"))).toBe(0);
  });
});
