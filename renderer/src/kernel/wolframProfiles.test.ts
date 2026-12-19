import {it} from "vitest";
import assert from "node:assert/strict";
import {compareProfile} from "./wolframProfiles";
const header={version:1,digits:15};
it("integrates both orientations and catches a sign error",()=>{
  const wire={...header,profile:"contour",path:"unit circle",function:"1/z",orientation:[1,-1],
    values:[0,2*Math.PI,0,-2*Math.PI]};
  assert.ok(compareProfile("contour",wire).passes);
  wire.values[3]*=-1;
  assert.ok(!compareProfile("contour",wire).passes);
});
it("checks complex Fourier phase, scaling, and signed frequencies",()=>{
  const frequencies=[-1,0,1,2];
  const wire={...header,profile:"transform",function:"exp(-(x-1)^2/2)",parameters:[1,-1],frequencies,
    values:frequencies.flatMap(w=>[Math.cos(w),-Math.sin(w)].map(x=>x*Math.sqrt(2*Math.PI)*Math.exp(-w*w/2)))};
  assert.ok(compareProfile("transform",wire).passes);
  assert.throws(()=>compareProfile("transform",{...wire,parameters:[1,1]}));
  wire.values[1]*=-1;
  assert.ok(!compareProfile("transform",wire).passes);
});
it("verifies the box and constrained optimum",()=>{
  const wire={...header,profile:"optimum",objective:"(x-3)^2+2*(y+1)^2",lower:[0,-2],upper:[2,2],values:[2,-1,1]};
  assert.ok(compareProfile("optimum",wire).passes);
  assert.throws(()=>compareProfile("optimum",{...wire,upper:[3,2]}));
  assert.ok(!compareProfile("optimum",{...wire,values:[3,-1,0]}).passes);
});
it("checks the recorded seed, all ordered samples and the sample variance convention",()=>{
  const wire={...header,profile:"statistics",seed:17,recurrence:"(37s+11) mod 101",ddof:1,
    samples:[34,57,100,75,59,73,86,62,83,52,16,98,1,48,70,76],values:[61.875,750.5166666666667,66]};
  assert.ok(compareProfile("statistics",wire).passes);
  for(const change of [{seed:18},{samples:wire.samples.slice().reverse()},{ddof:0},{profile:"optimum"}])
    assert.throws(()=>compareProfile("statistics",{...wire,...change}));
});
