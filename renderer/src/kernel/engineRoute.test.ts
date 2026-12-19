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
