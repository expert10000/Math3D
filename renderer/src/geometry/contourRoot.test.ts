import {describe,it,expect} from "vitest";
import {straddlesContour,contourFraction,refineContourRoot} from "./contourRoot";
describe("Geometry contour root qualification",()=>{
  it.each([1e-300,1,1e300])("keeps roots invariant under field scaling by %s",scale=>{
    const evaluate=(t:number)=>({point:[t,0,0] as [number,number,number],value:scale*(t-.1234567)});
    const result=refineContourRoot(evaluate(0),evaluate(1),0,evaluate);
    expect(result?.[0]).toBeCloseTo(.1234567,12);
    expect(straddlesContour(scale,scale*2,0)).toBe(false);
    expect(contourFraction(-scale,scale,0)).toBe(.5);
  });
  it("avoids overflow in finite opposite extreme values",()=>{
    expect(contourFraction(-1.7e308,1.7e308,0)).toBe(.5);
    expect(contourFraction(1.7e308,-1.7e308,-1e308)).toBeCloseTo(2.7/3.4,12);
  });
  it.each([1e-300,1,1e300])("rejects a finite sign discontinuity at scale %s",scale=>{
    const evaluate=(t:number)=>({point:[t,0,0] as [number,number,number],value:t<.234567?scale:-scale});
    expect(refineContourRoot(evaluate(0),evaluate(1),0,evaluate)).toBeNull();
  });
  it("rejects nonfinite samples and a pole rather than drawing a false zero",()=>{
    const evaluate=(t:number)=>({point:[t,0,0] as [number,number,number],value:1/(t-.234567)});
    expect(refineContourRoot(evaluate(0),evaluate(1),0,evaluate)).toBeNull();
    expect(straddlesContour(NaN,1,0)).toBe(false);
  });
});
