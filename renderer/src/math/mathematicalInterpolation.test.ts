import { describe, expect, it } from "vitest";
import { createMathematicalInterpolation, evaluateMathematicalInterpolation, type MathematicalInterpolationOptions } from "@math3d/core";
const build=(points:readonly {x:number;y:number}[],options:MathematicalInterpolationOptions)=>{
  const r=createMathematicalInterpolation(points,options);expect(r.status).toBe("value");
  if(r.status!=="value")throw Error(r.reason);return r.interpolant;
};
const at=(s:ReturnType<typeof build>,x:number)=>{
  const r=evaluateMathematicalInterpolation(s,x);expect(r.status).toBe("value");
  if(r.status!=="value")throw Error(r.reason);return r;
};
describe("MK-C04 interpolation",()=>{
  const points=[{x:0,y:0},{x:1,y:2},{x:3,y:1},{x:4,y:3}];
  it("linear interpolation hits knots, reports a kink and does not extrapolate",()=>{
    const s=build(points,{method:"linear"});
    for(const p of points)expect(at(s,p.x).value).toBeCloseTo(p.y,12);
    expect(at(s,.5)).toMatchObject({value:1,firstDerivative:2,secondDerivative:0});
    expect(at(s,1).firstDerivative).toBeNull();expect(at(s,1).secondDerivative).toBeNull();
    expect(evaluateMathematicalInterpolation(s,-1)).toMatchObject({status:"unsupported",reason:"extrapolation-disabled"});
    expect(evaluateMathematicalInterpolation(s,NaN).status).toBe("invalid");
  });
  it("natural cubic hits nonuniform knots and verifies C2 and natural boundary",()=>{
    const s=build(points,{method:"cubic",boundary:{kind:"natural"}});
    for(const p of points)expect(at(s,p.x).value).toBeCloseTo(p.y,12);
    expect(s.maximumKnotResidual).toBeLessThan(1e-12);
    expect(s.maximumFirstDerivativeJump).toBeLessThan(1e-12);expect(s.maximumSecondDerivativeJump).toBeLessThan(1e-12);
    expect(at(s,0).secondDerivative).toBeCloseTo(0,12);expect(at(s,4).secondDerivative).toBeCloseTo(0,12);
    expect(s.maximumBoundaryResidual).toBeLessThan(1e-12);
  });
  it("clamped cubic reproduces x³ on nonuniform knots and both slopes",()=>{
    const s=build([0,.5,2,3].map(x=>({x,y:x**3})),{method:"cubic",boundary:{kind:"clamped",leftSlope:0,rightSlope:27}});
    for(const x of [0,.25,1,1.9,2.5,3]){
      const r=at(s,x);expect(r.value).toBeCloseTo(x**3,10);expect(r.firstDerivative).toBeCloseTo(3*x*x,10);expect(r.secondDerivative).toBeCloseTo(6*x,10);
    }
    expect(s.maximumBoundaryResidual).toBeLessThan(1e-10);
  });
  it("supports two-knot natural and clamped cubic",()=>{
    const p=[{x:0,y:0},{x:1,y:1}];
    expect(at(build(p,{method:"cubic",boundary:{kind:"natural"}}),.5).value).toBeCloseTo(.5,12);
    expect(at(build(p,{method:"cubic",boundary:{kind:"clamped",leftSlope:0,rightSlope:3}}),.5).value).toBeCloseTo(.125,12);
  });
  it("rejects duplicates, unordered knots, nonfinite data, missing boundary, and excessive knots",()=>{
    expect(createMathematicalInterpolation([{x:1,y:1},{x:1,y:2}],{method:"linear"})).toMatchObject({status:"invalid",reason:"knots-must-be-strictly-increasing"});
    expect(createMathematicalInterpolation([...points].reverse(),{method:"linear"}).status).toBe("invalid");
    expect(createMathematicalInterpolation([{x:1,y:Infinity},{x:2,y:0}],{method:"linear"}).status).toBe("invalid");
    expect(createMathematicalInterpolation(points,{method:"cubic"} as MathematicalInterpolationOptions).status).toBe("invalid");
    expect(createMathematicalInterpolation(Array.from({length:2049},(_,x)=>({x,y:x})),{method:"linear"}).status).toBe("limit");
  });
});
