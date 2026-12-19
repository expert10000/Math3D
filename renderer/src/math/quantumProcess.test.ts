import {it} from "vitest";
import assert from "node:assert/strict";
import {channelChoi,channelTransfer} from "../../../packages/core/src/quantumProcess";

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
it("recovers signed Y and the affine displacement from six physical probes",()=>{
  const a=channelTransfer(loss);
  near(a.offset[2],.36);near(a.matrix[0][0],.8);near(a.matrix[1][1],.8);
  near(a.matrix[2][2],.64);near(a.error,0);near(a.samples[3][1],-.8);
  const z=channelTransfer({channel:"dephasing",strength:1});
  near(z.matrix[2][2],1);near(z.matrix[1][1],0);
});
