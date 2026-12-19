import {it} from "vitest";
import assert from "node:assert/strict";
import {channelChoi} from "../../../packages/core/src/quantumProcess";

const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-11,x+" vs "+y);
const loss={channel:"relaxation" as const,strength:.36};
const mix={channel:"depolarization" as const,strength:1};
it("checks normalized Choi spectra, reference and output marginals independently",()=>{
  const a=channelChoi(loss);
  near(a.traceError,0);near(a.unitalError,.18);
  assert.equal(a.rank,2);
  near(a.state.spectrum[3],.82);
  near(a.state.spectrum[2],.18);
  assert.equal(channelChoi(mix).rank,4);
  assert.equal(channelChoi({...mix,strength:0}).rank,1);
  assert.throws(()=>channelChoi({...loss,strength:2}));
});
