import {it} from "vitest";
import assert from "node:assert/strict";
import {defaults} from "./mathRuntime";
import {engineHealth} from "./engineHealth";
import {runtimeSnapshot,savePolicy,scanRuntimes,testEngines,publishTorusProbe} from "./mathPreferences";
import type {MathBridge} from "@math3d/core/mathExecution";

it("keeps activation, policy, probe and calculation evidence independent",()=>{
  const policy={...defaults,offline:false};
  const failed=engineHealth("wolfram",policy,{available:false,version:"",reason:"WL_LICENSE"});
  assert.equal(failed.installed,"Yes");
  assert.equal(failed.activation,"Required");
  assert.equal(failed.ready,false);
  const detected=engineHealth("wolfram",policy,{available:false,reason:"WL_KERNEL",version:""});
  assert.equal(detected.activation,"Unknown");
  assert.equal(detected.tested,"Untested");
  const ready={version:"15",available:true};
  assert.equal(engineHealth("wolfram",defaults,ready).ready,false);
  assert.equal(engineHealth("wolfram",policy,ready,{example:0,version:"14",elapsedMs:1,passed:true,message:""}).tested,"Untested");
  const torus=engineHealth("wolfram",policy,undefined,undefined,{available:true,message:"Ready"});
  assert.equal(torus.activation,"Confirmed");
  assert.equal(torus.ready,false);
});

it("tests pinned examples, catches mismatches and invalidates checks on policy change",async()=>{
  const policy={...defaults,offline:false};
  const bridge:MathBridge={probe:async()=>({available:true,version:"15"}),
    run:async p=>p==="sage"?["4"]:["-3","0","3"],cancel:async()=>{}};
  try{
    savePolicy(policy);
    await scanRuntimes(bridge);
    await testEngines(0,bridge);
    const {trials}=runtimeSnapshot();
    assert.ok(trials.native?.passed&&trials.wolfram?.passed&&trials.python?.passed);
    assert.equal(trials.sage?.passed,false);
    savePolicy(defaults);
    publishTorusProbe(policy,{available:true,message:"Old"});
    assert.equal(runtimeSnapshot().torus,null);
    assert.deepEqual(runtimeSnapshot().trials,{});
    assert.equal(runtimeSnapshot().inventory.wolfram,undefined);
  }finally{savePolicy(defaults);}
});
