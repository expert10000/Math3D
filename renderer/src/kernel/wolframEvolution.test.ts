import {it} from "vitest";
import assert from "node:assert/strict";
import {compareEvolution} from "./wolframEvolution";
const times=[0,.25,.5,1,2],fractions=[0,.25,.5,.75,1],common={version:1,digits:15,times};
it("checks Native position and velocity against the fixed oscillator IVP",()=>{
  const wire={...common,profile:"oscillator",initial:[1,0],values:times.map(t=>[Math.cos(t),-Math.sin(t)])};
  const r=compareEvolution("oscillator",wire);
  assert.ok(r.passes);assert.equal(r.rows.length,10);
  assert.throws(()=>compareEvolution("oscillator",{...wire,digits:50}));
  wire.values[2][1]*=-1;
  assert.ok(!compareEvolution("oscillator",wire).passes);
});
it("checks heat evolution and rejects changed boundary data or a damaged interior reference",()=>{
  const wire={...common,profile:"heat",interval:"0..pi",boundary:[0,0],initial:"sin(x)",diffusivity:1,fractions,
    values:times.map(t=>fractions.map(f=>Math.exp(-t)*Math.sin(Math.PI*f)))};
  const r=compareEvolution("heat",wire);
  assert.ok(r.passes);assert.equal(r.rows.length,25);
  assert.throws(()=>compareEvolution("heat",{...wire,boundary:[0,1]}));
  wire.values[3][2]+=1e-6;
  assert.ok(!compareEvolution("heat",wire).passes);
});
