import {describe,it,expect} from "vitest";
import {evaluateRationalForm,makeExactInteger as I,compareExact,reopenRationalForm} from "@math3d/core";
import {rationalStudy,rationalPlot} from "./rationalStudy";
describe("MK-N04 rational studies",()=>{
  it("reopens the reduced graph without filling its hole",()=>{
    const study=rationalStudy("(x^2-1)/(x-1)");
    const form=reopenRationalForm(JSON.stringify(study));
    expect(form.expression.root.kind).toBe("add");
    expect(evaluateRationalForm(form,I("1"))).toBeNull();
    expect(compareExact(evaluateRationalForm(form,I("2")),I("3"))).toBe(0);
    expect(rationalPlot(form)?.holes[0].at).toBe(1);
    expect(rationalPlot(form)?.path.match(/M/g)).toHaveLength(2);
    expect(()=>reopenRationalForm(JSON.stringify({...form,points:[]}))).toThrow();
  });
  it("normalizes content and distinguishes residual poles",()=>{
    const a=rationalStudy("(-6*x^2+6)/(-3*x+3)");
    expect(a.numerator).toEqual(rationalStudy("2*x+2").numerator);
    expect(rationalStudy("(x-1)/(x-1)^2").points[0].limit).toBeNull();
    expect(()=>rationalStudy("x/(x-x)")).toThrow();
    expect(()=>rationalStudy("1/(1/x)")).toThrow();
    expect(()=>rationalStudy("x^33/x")).toThrow();
    expect(rationalPlot(rationalStudy("1/(x^2-2)"))).toBeNull();
  });
});
