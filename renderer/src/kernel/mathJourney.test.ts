import {torusEquation} from "./mathTorus";
import {it} from "vitest";
import assert from "node:assert/strict";
import {parseJourney,runJourney,examples,validateJourney} from "./mathJourney";
import {defaults} from "./mathRuntime";

it("replays exact algebra with stable links and new jobs",async()=>{
  const journey=parseJourney(examples.algebra);
  const a=await runJourney(journey);
  const b=await runJourney(parseJourney(JSON.stringify(journey)),{replay:JSON.parse(JSON.stringify(a.manifest))});
  assert.deepEqual(a.manifest,b.manifest);
  assert.deepEqual(b.records[1].value,["-3","0","3"]);
  assert.deepEqual(b.records[3].value,["-1","1"]);
  assert.equal(b.records[5].formula,"3*x^2-3");
  assert.ok(b.records[4].plot?.path);
  assert.equal(b.records[1].run?.source.structuralHash,b.manifest.sourceHash);
  assert.notEqual(a.records[1].run?.primary.jobId,b.records[1].run?.primary.jobId);
});
it("checks torus curvature using an independent analytic reference",{timeout:30000},async()=>{
  const a=await runJourney(parseJourney(examples.torus));
  const value=a.records[0].value as import("./mathTorus").TorusStudy;
  value.samples.forEach((s,i)=>assert.ok(Math.abs(s.values.K!-[.25,0,-.5][i])<1e-10));
  assert.deepEqual(torusEquation(value,-1).rows,[["1","2"]]);
  assert.deepEqual(torusEquation(value,1).rows,[["-1","4"]]);
  assert.ok(value.refinement.every(r=>r.observation==="decreased"));
  assert.ok(Math.abs(value.integral.area-12*Math.PI**2)<1e-9);
  assert.throws(()=>parseJourney("K = atlas 1,3"));
  assert.equal(a.records[1].value,"numerical-agreement");
  await runJourney(a.journey,{replay:a.manifest});
});
it("rejects code, cycles, duplicate identifiers, unknown fields and orphan outputs",()=>{
  for(const text of ["let x = process.exit()","let a = x;alert(1)","a = show b\nb = show a","let x = 1\nlet x = 2","let x = 1\nb = exec x"])
    assert.throws(()=>parseJourney(text));
  const j=parseJourney(examples.algebra);
  for(const patch of [{extra:1},{outputs:["missing"]},{policy:{...j.policy,fallback:true}},{version:2}])
    assert.throws(()=>validateJourney({...j,...patch}));
});
it("fails closed on replay mismatches, unsupported pins and stale or cancelled execution",async()=>{
  const j=parseJourney(examples.algebra);
  const {manifest}=await runJourney(j);
  await assert.rejects(runJourney(j,{inventory:{}}),/unavailable/);
  await assert.rejects(runJourney(j,{replay:{...manifest,backendVersion:"old"}}),/version/);
  await assert.rejects(runJourney({...j,revision:2},{replay:manifest}),/source/);
  manifest.results[1].hash="changed";
  await assert.rejects(runJourney(j,{replay:manifest}),/mismatch/);
  await assert.rejects(runJourney(j,{current:()=>null}),/Stale/);
  const c=new AbortController();
  const pending=runJourney(j,{signal:c.signal});c.abort();
  await assert.rejects(pending,/abort/i);
  await assert.rejects(runJourney(parseJourney("define p = x\na = verify p")),/successful check/);
  assert.throws(()=>parseJourney(examples.torus,{...defaults,provider:"native",exact:true}));
});
