import {it} from "vitest";
import assert from "node:assert/strict";
import {torusChain,verifyTorusChain,rationalChainRanks} from "./wolframTopology";
it("validates oriented boundaries before ranks and rejects unsupported integer claims",()=>{
  const wire={...torusChain,ranks:[1,1],betti:[1,2,1]};
  assert.deepEqual(verifyTorusChain(wire).chain.betti,[1,2,1]);
  assert.throws(()=>rationalChainRanks([[1,0]],[[1],[0]]),/condition/);
  for(const patch of [{ranks:[0,1]},{orientation:"rows"},{coefficients:"Z"},{torsion:[2]}])
    assert.throws(()=>verifyTorusChain({...wire,...patch}));
});
