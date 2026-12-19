import {it} from "vitest";
import assert from "node:assert/strict";
import {defaults,local} from "./mathRuntime";
import {rememberTrial,routeDecision} from "./engineRoute";
import {engineExamples} from "./engineExamples";

const policy={...defaults,offline:false};
const setup=()=>({...local,wolfram:{available:true,version:"15"}});
function series(inventory:ReturnType<typeof setup>,now:number){
  for(const provider of ["native","wolfram"] as const){
    const times=provider==="native"?[8,9,10]:[1,2,100];
    times.forEach((elapsedMs,i)=>rememberTrial(inventory,provider,{version:inventory[provider]!.version,
      example:0,result:engineExamples[0].expected,passed:true,job:provider+i,elapsedMs,message:"ok"},now));
  }
}
it("uses fresh medians only for Auto on this discovery, workload and version",()=>{
  const inv=setup();
  series(inv,1000);
  const plan=routeDecision(0,policy,inv,1001);
  assert.equal(plan.timed,true);
  assert.deepEqual(plan.plan.order,["wolfram"]);
  assert.deepEqual(routeDecision(0,defaults,inv,1001).plan.order,["native"]);
  assert.deepEqual(routeDecision(0,{...policy,provider:"native"},inv,1001).plan.order,["native"]);
  assert.equal(routeDecision(0,policy,{...inv},1001).timed,false);
  assert.equal(routeDecision(1,policy,inv,1001).timed,false);
  assert.equal(routeDecision(0,policy,inv,601001).timed,false);
  inv.wolfram.version="16";
  assert.equal(routeDecision(0,policy,inv,1001).timed,false);
});
it("excludes fast wrong results even from fallback and requires distinct fresh retests",()=>{
  const inv=setup();
  series(inv,1000);
  const trial={version:"15",example:0,passed:true,job:"again",elapsedMs:0,message:"ok"};
  rememberTrial(inv,"wolfram",{...trial,result:["0"]},1001);
  assert.deepEqual(routeDecision(0,{...policy,fallback:true},inv,1002).plan.order,["native"]);
  for(let i=0;i<3;i++)rememberTrial(inv,"wolfram",{...trial,result:engineExamples[0].expected},1003);
  assert.equal(routeDecision(0,policy,inv,1004).timed,false);
});

import {runExampleRoute,type RouteTrace} from "./engineRoute";
import type {MathBridge} from "@math3d/core/mathExecution";
const bridge:MathBridge={probe:async()=>setup().wolfram,cancel:async()=>{},run:async()=>["-3","0","3"]};
const signal=()=>new AbortController().signal;
const pinned={...policy,provider:"wolfram" as const};
it("replays the actual provider with a new job, refuses stale input, version, policy and edited records",async()=>{
  const inv=setup();
  const {record}=await runExampleRoute(0,pinned,inv,bridge,signal());
  const replay=await runExampleRoute(0,policy,inv,bridge,signal(),record);
  assert.equal(replay.record.run.primary.backendId,"wolfram");
  assert.notEqual(replay.record.run.primary.jobId,replay.parentJob);
  assert.equal(replay.parentJob,record.run.primary.jobId);
  await assert.rejects(runExampleRoute(1,policy,inv,bridge,signal(),record),/Stale/);
  await assert.rejects(runExampleRoute(0,defaults,inv,bridge,signal(),record));
  await assert.rejects(runExampleRoute(0,policy,inv,bridge,signal(),{...record,contentHash:"sha256:edited"}));
  inv.wolfram.version="16";
  await assert.rejects(runExampleRoute(0,policy,inv,bridge,signal(),record),/version/);
  assert.equal((await runExampleRoute(0,policy,inv,bridge,signal())).record.run.primary.backendId,"native");
});
it("logs safe busy retry and fallback only for new runs, never for strict replay or invalid replies",async()=>{
  const inv=setup(),prefer={...pinned,fallback:true};
  const busy={...bridge,run:async()=>"math3d-worker-busy"};
  const {record}=await runExampleRoute(0,pinned,inv,bridge,signal());
  const routed=await runExampleRoute(0,prefer,inv,busy,signal());
  assert.deepEqual(routed.trace.map(t=>t.engine),["wolfram","wolfram","native"]);
  assert.equal(routed.record.run.fallback,"Worker busy");
  let trace:RouteTrace[]=[];
  await assert.rejects(runExampleRoute(0,prefer,inv,busy,signal(),record,t=>{trace=t;}));
  assert.equal(trace.length,1);
  await assert.rejects(runExampleRoute(0,prefer,inv,{...bridge,run:async()=>["9"]},signal(),undefined,t=>{trace=t;}));
  assert.equal(trace.length,1);
  assert.deepEqual(routeDecision(0,prefer,inv).plan.order,["native"]);
});
it("will not retry an aborted route",async()=>{
  const control=new AbortController();
  let calls=0;
  await assert.rejects(runExampleRoute(0,{...pinned,fallback:true},setup(),{
    ...bridge,run:async()=>{calls++;control.abort();return "math3d-worker-busy";}
  },control.signal));
  assert.equal(calls,1);
});
