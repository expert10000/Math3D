import {it,vi} from "vitest";
import assert from "node:assert/strict";
import {engineBench} from "./engineBench";
import {benchmarkWorker} from "./benchmarkWorker";

vi.mock("../../src/main/ipc/mathWorker",()=>({invokeWorker:()=>{throw Error("Unexpected worker launch");}}));

it("compares eligible fixtures, preserves failures and requires explicit Wolfram permission",async()=>{
  let calls=0;
  const report=await engineBench(["native","wolfram","python","sage"],2,false,async(p,request)=>{
    assert.notEqual(p,"wolfram");
    if(p==="sage")throw Error("unavailable");
    if(request.method==="probe")return "test-version";
    calls++;
    if(request.method==="differentiate")return {value:["2"],solveMs:0};
    throw Error("worker failure");
  });
  assert.equal(calls,6);
  assert.deepEqual(report.engines.map(e=>e.status),["pass","unavailable","failure","unavailable"]);
  assert.equal(report.engines[2].trials.length,6);
  assert.equal(report.engines[2].trials[0].status,"mismatch");
  assert.ok(report.engines[0].trials.every(t=>"verifyMs" in t&&t.verifyMs>=0));
  await assert.rejects(engineBench(["native","native"],1,false,async()=>null));
});

it("stops a cancelled evidence run before another worker can start",()=>{
  const controller=new AbortController();
  const dispatch=benchmarkWorker(undefined,controller.signal);
  controller.abort();
  assert.throws(()=>dispatch("wolfram",{method:"probe"}),{name:"AbortError"});
});
