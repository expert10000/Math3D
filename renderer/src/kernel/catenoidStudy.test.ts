import {bindCatenoidMesh,checkCatenoidMesh} from "./catenoidMesh";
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

it("retains the original periodic mesh bytes and excludes the two boundary rings",()=>{
  const study=defineCatenoid(input),linked=bindCatenoidMesh(study);
  expect(linked.binding.vertices.filter(v=>v.eligible)).toHaveLength(112);
  expect(linked.binding.vertices).toHaveLength(144);
  expect(linked.mesh.indices![15*6+1]).toBe(0);
  checkCatenoidMesh(study,linked);
  expect(()=>checkCatenoidMesh({...study,seam:"split"},linked)).toThrow();
  expect(()=>checkCatenoidMesh(defineCatenoid({...input,revision:2}),linked)).toThrow();
  linked.bytes[5]^=1;
  expect(()=>checkCatenoidMesh(study,linked)).toThrow();
  linked.bytes[5]^=1;
  linked.mesh.positions[0]+=1;
  expect(()=>checkCatenoidMesh(study,linked)).toThrow();
});
