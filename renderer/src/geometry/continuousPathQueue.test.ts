import {describe,it,expect} from "vitest";
import {ContinuousPathQueue} from "./continuousPathQueue";
import type {GeodesicSurfacePathResponse,GeodesicSurfacePathRequest} from "@math3d/core";
const request=(face:number):Omit<GeodesicSurfacePathRequest,"jobId">=>({mesh:{V:[],F:[]},sources:[],target:{face,bary:[1,0,0]}});
const tick=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
describe("Geometry continuous-path scheduling",()=>{
  it("discards active stale results and coalesces waiting requests to the latest",async()=>{
    const calls:number[]=[],resolve:((response:GeodesicSurfacePathResponse)=>void)[]=[];
    const queue=new ContinuousPathQueue(async r=>{calls.push(r.target.face);return new Promise(done=>resolve.push(done));});
    const first=queue.submit(request(1));await tick();const second=queue.submit(request(2)),third=queue.submit(request(3));
    expect(await second).toBeNull();expect(calls).toEqual([1]);resolve[0]({ok:false,error:"old"});expect(await first).toBeNull();await tick();
    expect(calls).toEqual([1,3]);resolve[1]({ok:false,error:"latest"});expect(await third).toEqual({ok:false,error:"latest"});
  });
  it("does not dispatch cancelled waiting work and converts transport failures",async()=>{
    let finish!:(r:GeodesicSurfacePathResponse)=>void;let count=0;
    const queue=new ContinuousPathQueue(async()=>{count++;if(count===1)return new Promise(done=>finish=done);throw new Error("offline");});
    const first=queue.submit(request(1));await tick();const pending=queue.submit(request(2));queue.cancel();expect(await pending).toBeNull();
    finish({ok:false,error:"discard"});expect(await first).toBeNull();await tick();expect(count).toBe(1);
    expect(await queue.submit(request(3))).toEqual({ok:false,error:"offline"});
  });
});
