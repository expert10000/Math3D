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

import {graphRoots} from "./nativeGraph";
it("retains multiplicity and excludes saved open endpoints from the certificate view",()=>{
  const text="(x+2)*(x-1)^2";
  const r=graphRoots(text,{...domain,includeMin:false},"-2","2");
  assert.equal(r.total,2);assert.equal(r.roots.length,1);assert.equal(r.roots[0].multiplicity,2);
  assert.equal(graphRoots("x^2-2",domain,"0","2").roots.length,1);
  assert.equal(graphRoots("x^2+1",domain,"-2","2").roots.length,0);
  assert.throws(()=>graphRoots("1/x",domain,"-2","2"));
});

it("respects Graph precedence and checks exact boundaries before binary rounding",()=>{
  assert.equal(graphRoots("-x^2+1",domain,"-2","2").roots.length,2);
  assert.throws(()=>graphRoots("x-1",{...domain,min:1},"0.99999999999999999","2"),/beyond/);
  assert.throws(()=>graphRoots("symbol(x)",domain,"-1","1"),/Graph polynomial/);
});
