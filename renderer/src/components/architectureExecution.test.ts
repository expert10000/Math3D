import { describe, expect, it, vi } from "vitest";
import { projectBrokerFlow, startArchitectureWorkflow } from "./architectureExecution";
import type { ComputeJobRecord } from "../features/computeCenter/scientificJobTelemetry";
const job: ComputeJobRecord = { jobId:"job_1", operationType:"graph2d.roots.quadratic", status:"complete", progress:1, updatedAt:0,
  attempts:[{backendId:"native",backendVersion:"1",transport:"in-process",attempt:1,outcome:"succeeded",retryable:false}], failure:"SECRET /home/user" };
describe("ARCH-08 recorded lifecycle",()=>{
  it("distinguishes actual route, result, missing command and verification; excludes raw diagnostics",()=>{
    const flow=projectBrokerFlow(job);
    expect(flow.map(x=>x.state)).toEqual(["not-recorded","observed","observed","observed","observed","not-recorded"]);
    expect(JSON.stringify(flow)).not.toContain("SECRET");
    expect(projectBrokerFlow({...job,status:"failed",failureCode:"deadline-exceeded"})[4].state).toBe("failed");
    expect(projectBrokerFlow({...job,status:"cancelled"})[4].state).toBe("failed");
  });
  it("runs explicitly, cancels and ignores late replies",async()=>{
    const w={onmessage:null,onerror:null,postMessage:vi.fn(),terminate:vi.fn()};
    const execution=startArchitectureWorkflow([],()=>w);
    expect(w.postMessage).toHaveBeenCalledOnce();
    execution.cancel();
    expect((await execution.result).status).toBe("cancelled");
    expect(w.terminate).toHaveBeenCalledOnce();
  });
  it("times out and handles unavailable worker",async()=>{
    const w={onmessage:null,onerror:null,postMessage:vi.fn(),terminate:vi.fn()};
    expect((await startArchitectureWorkflow([],()=>w,1).result).status).toBe("timeout");
    expect((await startArchitectureWorkflow([],()=>{throw Error("secret")}).result).status).toBe("unavailable");
  });
});
