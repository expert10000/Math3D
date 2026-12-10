import {describe,it,expect} from "vitest";
import {Vector3} from "three";
import {getGeometryExactSurfacePreset} from "./exactSurfaceAnalysis";
import {traceSurfaceColorContours,type SurfaceContourInput} from "./adaptiveSurfaceContours";

const plane=getGeometryExactSurfacePreset("plane");
const circle=(radius=.06,detail:"balanced"|"fine"="balanced"):SurfaceContourInput=>({definition:plane,scalar:p=>(p.x-.123)**2+(p.y-.234)**2-radius**2,
  positions:[-1,-1,0,1,-1,0,1,1,0,-1,1,0],indices:[0,1,2,0,2,3],values:[1,1,1,1],levels:[0],detail});
const midpointError=(lines:ReturnType<typeof traceSurfaceColorContours>["contours"],radius:number)=>Math.max(...lines.map(line=>{
  const p=new Vector3(...line.points[0]).add(new Vector3(...line.points[1])).multiplyScalar(.5);return Math.abs(Math.hypot(p.x-.123,p.y-.234)-radius);}));
describe("Adaptive Geometry source contours",()=>{
  it("finds and closes a small loop between coarse display vertices",()=>{
    const result=traceSurfaceColorContours(circle());expect(result.contours.length).toBeGreaterThan(30);
    const degree=new Map<string,number>();for(const line of result.contours)for(const p of line.points){
      expect(Math.hypot(p[0]-.123,p[1]-.234)).toBeCloseTo(.06,7);
      const key=p.map(v=>Math.round(v*1e8)).join(":");degree.set(key,(degree.get(key)??0)+1);
    }
    expect(Array.from(degree.values()).every(n=>n===2)).toBe(true);
    expect(result.sampling.budgetLimited).toBe(false);expect(result.sampling.method).toBe("adaptive-source");
  });
  it("reduces polyline chord error at High detail",()=>{
    const balanced=traceSurfaceColorContours(circle()),fine=traceSurfaceColorContours(circle(.06,"fine"));
    expect(midpointError(fine.contours,.06)).toBeLessThan(midpointError(balanced.contours,.06)/2);
    expect(fine.contours.length).toBeGreaterThan(balanced.contours.length);
    expect(fine.sampling.evaluations).toBeLessThanOrEqual(360000);
  });
  it("finds a loop smaller than the previous fixed chart spacing",()=>{
    const result=traceSurfaceColorContours(circle(.006,"fine"));expect(result.contours.length).toBeGreaterThan(12);
    for(const line of result.contours)for(const p of line.points)expect(Math.hypot(p[0]-.123,p[1]-.234)).toBeCloseTo(.006,7);
  });
  it.each([1e-300,1e300])("is invariant to scalar rescaling by %s",scale=>{
    const input=circle();const result=traceSurfaceColorContours({...input,scalar:(p,uv)=>scale*input.scalar(p,uv)!});
    expect(result.contours.length).toBeGreaterThan(30);for(const line of result.contours)for(const p of line.points)expect(Math.hypot(p[0]-.123,p[1]-.234)).toBeCloseTo(.06,7);
  });
  it("keeps the actual sphere/plane intersection even on microscopic geometry",()=>{
    const sphere=getGeometryExactSurfacePreset("sphere"),radius=1e-12;
    const result=traceSurfaceColorContours({definition:{...sphere,evaluate:(u,v)=>sphere.evaluate(u,v).map(x=>x*radius) as [number,number,number]},
      scalar:p=>p.z-.5*radius,positions:[-radius,-radius,-radius,radius,radius,radius],indices:[],values:[],levels:[0]});
    expect(result.contours.length).toBeGreaterThan(60);
    for(const line of result.contours)for(const p of line.points){expect(p[2]/radius).toBeCloseTo(.5,7);expect(Math.hypot(...p)/radius).toBeCloseTo(1,10);}
  });
  it("does not turn poles or sign discontinuities into zero contours",()=>{
    for(const scalar of [(p:Vector3)=>1/(p.x-.123),(p:Vector3)=>p.x<.123?-1:1]){
      const result=traceSurfaceColorContours({...circle(),scalar});expect(result.contours).toEqual([]);
    }
  });
  it("bounds evaluations and segments and reports incomplete output",()=>{
    const evaluated=traceSurfaceColorContours({...circle(),limits:{evaluations:10}});
    expect(evaluated.sampling.evaluations).toBeLessThanOrEqual(10);expect(evaluated.sampling.budgetLimited).toBe(true);
    const segmented=traceSurfaceColorContours({...circle(),limits:{segments:5}});
    expect(segmented.contours).toHaveLength(5);expect(segmented.sampling.segmentLimitReached).toBe(true);
    for(const line of segmented.contours)for(const p of line.points)expect(p.every(Number.isFinite)).toBe(true);
  });
  it("reports unresolved tangential detail instead of certifying completeness",()=>{
    const result=traceSurfaceColorContours({...circle(),scalar:p=>(p.x-.1234567)**2});
    expect(result.sampling.depthLimitReached).toBe(true);expect(result.contours).toEqual([]);
  });
  it("does not exhaust the workload on an identically zero surface region",()=>{
    const result=traceSurfaceColorContours({...circle(),scalar:()=>0});expect(result.contours).toEqual([]);
    expect(result.sampling.evaluations).toBeLessThan(2000);expect(result.sampling.budgetLimited).toBe(false);
  });
  it("preserves triangle-only interpolation and reports its actual method",()=>{
    const input={...circle(),definition:null,positions:[-1,0,0,1,0,0,0,1,0],indices:[0,1,2],values:[-1,1,1]};
    const result=traceSurfaceColorContours(input);expect(result.contours).toHaveLength(1);expect(result.sampling.method).toBe("triangle-linear");expect(result.sampling.evaluations).toBe(0);
    expect(result.contours[0].points).toContainEqual([0,0,0]);
  });
  it("reevaluates a nonlinear mesh scalar between positive vertices",()=>{
    const result=traceSurfaceColorContours({...circle(),definition:null,meshScalar:true,detail:"fine"});
    expect(result.sampling.method).toBe("adaptive-triangle");expect(result.contours.reduce((n,c)=>n+c.points.length-1,0)).toBeGreaterThan(30);
    expect(result.contours.every(c=>c.points.length<=256)).toBe(true);
    for(const line of result.contours)for(const p of line.points){expect(Math.hypot(p[0]-.123,p[1]-.234)).toBeCloseTo(.06,7);expect(p[2]).toBe(0);}
  });
  it("keeps mesh contours out of a removed strip and never samples an untrimmed chart",()=>{
    const input={...circle(),definition:{...plane,trims:[{id:"hole",description:"not an evaluator for the trimmed domain"}]},meshScalar:true,
      positions:[-1,-1,0,0,-1,0,0,1,0,-1,1,0, .4,-1,0,1,-1,0,1,1,0,.4,1,0],indices:[0,1,2,0,2,3,4,5,6,4,6,7],values:Array(8).fill(1),scalar:(p:Vector3)=>p.y};
    const result=traceSurfaceColorContours(input);expect(result.contours.length).toBeGreaterThan(1);
    for(const line of result.contours)for(const p of line.points){expect(p[1]).toBeCloseTo(0,9);expect(p[0]<=1e-12||p[0]>=.4-1e-12).toBe(true);}
  });
  it("rejects mesh scalar poles and bounds triangle refinement",()=>{
    expect(traceSurfaceColorContours({...circle(),definition:null,meshScalar:true,scalar:p=>1/(p.x-.123)}).contours).toEqual([]);
    const result=traceSurfaceColorContours({...circle(),definition:null,meshScalar:true,limits:{evaluations:15}});
    expect(result.sampling.budgetLimited).toBe(true);expect(result.sampling.evaluations).toBeLessThanOrEqual(15);
  });
});
