import {it} from "vitest";
import assert from "node:assert/strict";
import {compareNativeNumerics} from "./wolframNumerical";
it("recomputes actual Native SVD, terminal event and optimization against supplied values",()=>{
  const wire={version:1,singular:[3,2],rank:2,event:Math.log(2),point:2,value:1};
  assert.ok(compareNativeNumerics(wire).passes);
  assert.ok(!compareNativeNumerics({...wire,event:1}).passes);
  assert.throws(()=>compareNativeNumerics({...wire,point:null}));
});
