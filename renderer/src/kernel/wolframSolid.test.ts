import {it,expect} from "vitest";
import {compareWolframSolids} from "./wolframSolid";
const wire={version:1,provider:"wolfram",unit:"m^3",sphere:{radius:2,volume:[32,3,1]},
  torus:{major:2,minor:.5,volume:[1,1,2]}};
it("checks independent cross sections and reports three closed-shell volume errors",()=>{
  const {sphere,torus}=compareWolframSolids(wire);
  expect(sphere.native).toBeCloseTo(32*Math.PI/3,9);
  expect(torus.native).toBeCloseTo(Math.PI**2,9);
  for(const s of [sphere,torus]){
    expect(s.meshes).toHaveLength(3);
    expect(s.meshes[2].relativeError<.01&&s.meshes[0].error>s.meshes[2].error).toBe(true);
  }
  for(const patch of [{sphere:{radius:1,volume:[32,3,1]}},{unit:"cm^3"},{torus:{major:2,minor:.5,volume:[1,1,1]}}])
    expect(()=>compareWolframSolids({...wire,...patch})).toThrow();
});
