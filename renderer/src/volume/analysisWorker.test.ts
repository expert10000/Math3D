import { afterEach, describe, expect, it, vi } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { computeVolumeDerivativeFields, findVolumeCriticalPoints, measureThresholdRegion, runVolumeAnalysis } from "./analysis";
import { executeVolumeAnalysis, executeVolumeScalarSummary, installVolumeAnalysis, isVolumeScalarSummaryCurrent,
  planVolumeAnalysis, pruneVolumeAnalysisArrays, VOLUME_ANALYSIS_MEMORY_LIMIT,
  type VolumeAnalysisInput, type VolumeAnalysisMessage, type VolumeAnalysisRequest } from "./analysisWorker";
import { VolumeAnalysisWorkerClient, type VolumeAnalysisWorkerLike } from "./analysisWorkerClient";
import { adaptDenseGridVolume } from "./infrastructure";
import { VolumeTypedArrayStore } from "./typedArrayStore";

const input = (size = 5): VolumeAnalysisInput => {
  const grid: VolumeGrid = { dims: [size,size,size], origin:[10,20,30], spacing:[.5,1,2],
    direction:[0,-1,0,1,0,0,0,0,1], scalars: Float64Array.from({length:size**3},(_,i)=>2**40+i*.25) };
  const volume = adaptDenseGridVolume({id:"worker-analysis",label:"Fixture",sourceLabel:"Fixture",dataset:{kind:"volume",grid},grid,tracker:new Map()});
  return {volume,grid,threshold:2**40,isoValue:2**40+10,now:1};
};

class ControlledWorker implements VolumeAnalysisWorkerLike {
  onmessage: VolumeAnalysisWorkerLike["onmessage"] = null;
  onerror: VolumeAnalysisWorkerLike["onerror"] = null;
  onmessageerror: VolumeAnalysisWorkerLike["onmessageerror"] = null;
  request!: VolumeAnalysisRequest;
  terminated = false;
  postMessage(request: VolumeAnalysisRequest, transfer: Transferable[]) {
    this.request = structuredClone(request,{transfer});
  }
  terminate() { this.terminated = true; }
  emit(message: VolumeAnalysisMessage) { this.onmessage?.({data:message} as MessageEvent<VolumeAnalysisMessage>); }
}
afterEach(()=>vi.useRealTimers());

describe("Statistics + Iso Counts worker", () => {
  it.each([Float32Array, Float64Array])("matches Full Analysis with %p input including missing samples and exact iso equality", ScalarArray => {
    const args = input();
    const base = ScalarArray === Float64Array ? 2 ** 40 : 0;
    args.grid.scalars = ScalarArray.from({ length: 125 }, (_, index) => base + (index % 6) * .25);
    args.grid.scalars[0] = NaN;
    args.grid.scalars[124] = Infinity;
    args.isoValue = base + .5;
    const original = args.grid.scalars.slice();
    const full = executeVolumeAnalysis({ requestId: "full", input: args }, () => {});
    const packet = executeVolumeScalarSummary({ requestId: "summary", input: { ...args, scope: "summary" } }, () => {});
    expect(packet.scope).toBe("summary");
    expect(packet).not.toHaveProperty("arrays");
    expect(packet.summary.statistics).toEqual(full.summary.statistics);
    expect(packet.summary.iso).toEqual(full.summary.iso);
    expect(packet.summary.statistics.missingCount).toBe(2);
    expect(packet.summary.iso.equalCount).toBeGreaterThan(0);
    expect(packet.summary.iso.crossingEdgeCount).toBeGreaterThan(0);
    expect(packet.summary.source.dimensions).toEqual([5, 5, 5]);
    expect(packet.summary.source.sampledGridFingerprint).toBe(args.volume.provenance.sampledGridFingerprint);
    expect(args.grid.scalars).toEqual(original);
  });

  it("accounts for source, copy and percentile scratch for a 256³ scalar grid", () => {
    const args = input();
    for (const [ScalarArray, estimatedMiB] of [[Float32Array, 256], [Float64Array, 448]] as const) {
      const grid: VolumeGrid = { dims: [256, 256, 256], scalars: new ScalarArray(256 ** 3) };
      expect(planVolumeAnalysis({ ...args, grid }, "summary")).toBe(estimatedMiB * 1024 ** 2);
      expect(planVolumeAnalysis({ ...args, grid })).toBeGreaterThan(VOLUME_ANALYSIS_MEMORY_LIMIT);
    }
  });

  it("qualifies results against their sampled source and iso level", () => {
    const args = input();
    const { summary } = executeVolumeScalarSummary({ requestId: "summary", input: args }, () => {});
    expect(isVolumeScalarSummaryCurrent(summary, args.volume, args.isoValue!)).toBe(true);
    expect(isVolumeScalarSummaryCurrent(summary, args.volume, args.isoValue! + 1)).toBe(false);
    expect(isVolumeScalarSummaryCurrent(summary, { ...args.volume, provenance: {
      ...args.volume.provenance, sampledGridFingerprint: "changed",
    } }, args.isoValue!)).toBe(false);
  });

  it("withholds stale summary replies and rejects results from the other mode", async () => {
    vi.useFakeTimers();
    const args = { ...input(), scope: "summary" as const };
    const workers = [new ControlledWorker(), new ControlledWorker()];
    let next = 0, current = true;
    const client = new VolumeAnalysisWorkerClient(() => workers[next++]);
    const stale = client.run(args, { isCurrent: () => current });
    await vi.advanceTimersByTimeAsync(20);
    current = false;
    workers[0].emit({ type: "result", requestId: workers[0].request.requestId, packet: executeVolumeScalarSummary(workers[0].request, () => {}) });
    expect(await stale.promise).toMatchObject({ state: "stale" });
    expect(workers[0].terminated).toBe(true);

    const wrongMode = client.run(args, { isCurrent: () => true });
    await vi.advanceTimersByTimeAsync(20);
    workers[1].emit({ type: "result", requestId: workers[1].request.requestId, packet: executeVolumeAnalysis(workers[1].request, () => {}) });
    expect(await wrongMode.promise).toMatchObject({ state: "failed", message: expect.stringMatching(/wrong result type/) });
    expect(workers[1].terminated).toBe(true);
    client.dispose();
  });
});

describe("full Volume analysis worker",()=>{
  it("matches synchronous fields and Float64 statistics, then binds only complete results",()=>{
    const args=input(),source=args.grid.scalars.slice(),store=new VolumeTypedArrayStore();
    const sync=runVolumeAnalysis({...args,store:new VolumeTypedArrayStore()}),phases: string[]=[];
    const packet=executeVolumeAnalysis({requestId:"complete",input:args},message=>{if(message.type==="progress")phases.push(message.phase);});
    expect(packet.summary).toEqual(sync);
    expect(phases).toHaveLength(5);
    expect(packet.timing.phases.map(phase=>phase.phase)).toEqual(["Worker setup",...phases]);
    expect(packet.timing.phases.every(phase=>phase.durationMs>=0)).toBe(true);
    expect(packet.timing.phases.reduce((sum,phase)=>sum+phase.durationMs,0)).toBeCloseTo(packet.timing.executionMs,8);
    const owned=new Set<string>(); installVolumeAnalysis(packet,store,owned);
    expect(store.summary().handles).toBe(8);
    for(const {ref,data} of packet.arrays) expect(store.get(ref)).toBe(data);
    expect(args.grid.scalars).toEqual(source);
    const next=executeVolumeAnalysis({requestId:"next",input:{...args,now:2}},()=>{});
    installVolumeAnalysis(next,store,owned);
    pruneVolumeAnalysisArrays(store,owned,[next.summary.derivatives,next.summary.region]);
    expect(store.summary().handles).toBe(8);
    pruneVolumeAnalysisArrays(store,owned,[]);
    expect(store.summary()).toEqual({handles:0,byteLength:0,owners:0});
  });
  it("validates all result fields before publishing any storage",()=>{
    const packet=executeVolumeAnalysis({requestId:"bad",input:input()},()=>{});
    packet.arrays[7]={...packet.arrays[7],ref:{...packet.arrays[7].ref,elementCount:0}};
    const store=new VolumeTypedArrayStore(),owned=new Set<string>();
    expect(()=>installVolumeAnalysis(packet,store,owned)).toThrow(/payload/);
    expect(store.summary().handles).toBe(0); expect(owned.size).toBe(0);
  });
  it("withholds excessive metadata rather than truncating a scientific result",()=>{
    const grid:VolumeGrid={dims:[5,5,5],scalars:new Float32Array(125).fill(1)};
    expect(()=>findVolumeCriticalPoints(grid,computeVolumeDerivativeFields(grid),.01,2)).toThrow(/Too many critical/);
    for(let z=0;z<5;z++)for(let y=0;y<5;y++)for(let x=0;x<5;x++)grid.scalars[x+5*(y+5*z)]=(x+y+z)%2;
    expect(()=>measureThresholdRegion(grid,.5,1,6,2)).toThrow(/Too many disconnected/);
    const region=measureThresholdRegion(grid,.5,1);
    expect(region.components.length).toBeGreaterThan(25);
    expect(region.bounds).toEqual({min:[0,0,0],max:[4,4,4]});
  });
  it("cancels during preparation without constructing a worker",async()=>{
    vi.useFakeTimers();const factory=vi.fn(()=>new ControlledWorker()),client=new VolumeAnalysisWorkerClient(factory);
    const args=input(),handle=client.run(args,{isCurrent:()=>true});handle.cancel();
    await vi.advanceTimersByTimeAsync(20);
    expect(await handle.promise).toMatchObject({state:"cancelled"});expect(factory).not.toHaveBeenCalled();
    expect(args.grid.scalars.length).toBe(125);client.dispose();
  });
  it("transfers a copy, terminates busy work immediately and ignores late results",async()=>{
    vi.useFakeTimers();const worker=new ControlledWorker(),client=new VolumeAnalysisWorkerClient(()=>worker),args=input();
    const source=args.grid.scalars.slice(),handle=client.run(args,{isCurrent:()=>true});
    await vi.advanceTimersByTimeAsync(20);
    expect(worker.request.input.grid.scalars).toEqual(source);
    expect(args.grid.scalars).toEqual(source);expect(args.grid.scalars.byteLength).toBe(source.byteLength);
    const late=worker.onmessage!;handle.cancel();
    expect(worker.terminated).toBe(true);expect(await handle.promise).toMatchObject({state:"cancelled"});
    late({data:{type:"error",requestId:worker.request.requestId,message:"late"}} as MessageEvent<VolumeAnalysisMessage>);
    client.dispose();
  });
  it("supersedes jobs without allowing an old handle to cancel the replacement",async()=>{
    vi.useFakeTimers();const workers=[new ControlledWorker(),new ControlledWorker()];let index=0;
    const client=new VolumeAnalysisWorkerClient(()=>workers[index++]);
    const first=client.run(input(),{isCurrent:()=>true});await vi.advanceTimersByTimeAsync(20);
    const second=client.run(input(),{isCurrent:()=>true});await vi.advanceTimersByTimeAsync(20);
    expect(workers[0].terminated).toBe(true);expect(await first.promise).toMatchObject({state:"cancelled"});
    first.cancel();expect(workers[1].terminated).toBe(false);
    const packet=executeVolumeAnalysis(workers[1].request,()=>{});
    workers[1].emit({type:"result",requestId:workers[1].request.requestId,packet});
    expect(await second.promise).toMatchObject({state:"complete"});expect(workers[1].terminated).toBe(true);client.dispose();
  });
  it("withholds changed sources and settings at result admission",async()=>{
    vi.useFakeTimers();let current=true;const worker=new ControlledWorker(),client=new VolumeAnalysisWorkerClient(()=>worker);
    const handle=client.run(input(),{isCurrent:()=>current});await vi.advanceTimersByTimeAsync(20);
    current=false;worker.emit({type:"result",requestId:worker.request.requestId,packet:executeVolumeAnalysis(worker.request,()=>{})});
    expect(await handle.promise).toMatchObject({state:"stale"});expect(worker.terminated).toBe(true);client.dispose();
  });
  it("rejects a real 256³ full-analysis allocation before copying or starting a worker",async()=>{
    const args=input();args.grid={dims:[256,256,256],scalars:new Float32Array(256**3)};
    expect(planVolumeAnalysis(args)).toBeGreaterThan(VOLUME_ANALYSIS_MEMORY_LIMIT);
    const factory=vi.fn(()=>new ControlledWorker()),client=new VolumeAnalysisWorkerClient(factory);
    expect(await client.run(args,{isCurrent:()=>true}).promise).toMatchObject({state:"failed",message:expect.stringMatching(/512 MiB/)});
    expect(factory).not.toHaveBeenCalled();client.dispose();
  });
  it.each(["error","messageerror","timeout","postMessage"] as const)("settles and releases the worker on %s",async mode=>{
    vi.useFakeTimers();const worker=new ControlledWorker();
    if(mode==="postMessage")worker.postMessage=()=>{throw new Error("transfer failed");};
    const client=new VolumeAnalysisWorkerClient(()=>worker),handle=client.run(input(),{isCurrent:()=>true,timeoutMs:100});
    await vi.advanceTimersByTimeAsync(20);
    if(mode==="error")worker.onerror?.({message:"crashed",preventDefault:()=>{}} as ErrorEvent);
    if(mode==="messageerror")worker.onmessageerror?.({} as MessageEvent);
    if(mode==="timeout")await vi.advanceTimersByTimeAsync(100);
    expect(await handle.promise).toMatchObject({state:"failed"});expect(worker.terminated).toBe(true);client.dispose();
  });
});
