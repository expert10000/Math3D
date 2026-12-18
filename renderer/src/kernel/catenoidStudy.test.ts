import {it,expect} from "vitest";
import {defineCatenoid,catenoidReferenceAt,nativeCatenoid} from "./catenoidStudy";
const input={radius:1,lower:-1,upper:1,unit:"m",azimuth:16,revision:1} as const;
it("pins the chart, principal curvatures, orientation and units at the waist",()=>{
  const study=defineCatenoid(input);
  expect(catenoidReferenceAt(study,0,0)).toEqual({position:[1,0,0],K:-1,H:0,k1:1,k2:-1});
  expect(nativeCatenoid(study)(0,0).K).toBeCloseTo(-1,12);
  expect(nativeCatenoid(study)(2,1).H).toBeCloseTo(0,12);
  expect(()=>catenoidReferenceAt(study,2*Math.PI,0)).toThrow();
  for(const patch of [{radius:0},{radius:-1},{lower:2},{upper:Infinity},{lower:NaN},{revision:0}])
    expect(()=>defineCatenoid({...input,...patch})).toThrow();
  expect(defineCatenoid({...input,unit:"cm"}).hash).not.toBe(study.hash);
});
