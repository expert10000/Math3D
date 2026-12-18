import {it} from "vitest";
import assert from "node:assert/strict";
import {graphStudy} from "./nativeGraph";
const domain={min:-2,max:2,includeMin:true,includeMax:true};
it("shades the saved function and refuses a pole or an outside interval",()=>{
  const r=graphStudy("x^2",domain,"-1","1");
  assert.ok(r.canShade&&r.lines.length===257&&Math.abs(r.result.estimate!-2/3)<1e-12);
  assert.equal(graphStudy("1/x",domain,"-1","1").canShade,false);
  assert.throws(()=>graphStudy("x",domain,"-3","1"));
  assert.throws(()=>graphStudy("x+a",domain,"-1","1"));
});
