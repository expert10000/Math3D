import {it} from "vitest";
import assert from "node:assert/strict";
import {runFieldStudy,fieldBuffers,type FieldReply,type FieldInput} from "./fieldStudy";
import {fieldStudyClient,type FieldDelivery} from "./fieldStudyClient";
const input:FieldInput={n:16,domain:"square",orientation:1};
it("transfers indexed buffers with the same accepted field as a direct calculation",()=>{
  for(const domain of ["square","cylinder"] as const){
    const a=runFieldStudy({...input,domain}),b=runFieldStudy({...input,domain});
    const result=structuredClone(a,{transfer:fieldBuffers(a)});
    assert.equal(a.positions.byteLength,0);
    assert.deepEqual(result.grid,b.grid);assert.deepEqual(result.positions,b.positions);
    assert.ok(result.indices.every(i=>i<result.positions.length/3));
    assert.deepEqual(result.identities,b.identities);
  }
  assert.throws(()=>runFieldStudy({...input,n:4096}));
});
it("terminates stale workers, cancels cache delivery and isolates the two cached results",async()=>{
  let stops=0;
  const queue:(()=>void)[]=[];
  const client=fieldStudyClient(()=>({
    onerror:null,onmessage:null,terminate(){stops++;},
    postMessage(data){queue.push(()=>this.onmessage?.({data:{result:runFieldStudy(data),sent:0}} as MessageEvent<FieldReply>));}
  }));
  const received:FieldDelivery[]=[];
  const run=(n:number)=>client.run({...input,n},r=>received.push(r),m=>assert.fail(m));
  run(8);run(16);queue.shift()!();queue.shift()!();
  assert.equal(stops,2);assert.equal(received.length,1);
  received[0].result.grid.values.fill(0);
  run(16);client.cancel();await Promise.resolve();assert.equal(received.length,1);
  run(16);await Promise.resolve();
  assert.ok(received[1].cached&&received[1].result.grid.values[0]>0);
  run(8);queue.shift()!();run(32);queue.shift()!();
  assert.equal(client.cacheSize(),2);
  run(16);assert.equal(queue.length,1);client.cancel();queue.shift()!();
  assert.equal(received.length,4);
});

import {fieldProbe} from "./fieldStudy";
it("links the plot to the correct mesh node on the square and on the shared cylinder seam",()=>{
  for(const domain of ["square","cylinder"] as const){
    const r=runFieldStudy({...input,domain}),p=fieldProbe(r,7*r.grid.width+(domain==="square"?7:0));
    assert.equal(p.exact,1);
    assert.deepEqual(p.xyz,domain==="square"?[.5,.5,Math.fround(p.value)]:[1,0,.5]);
    assert.throws(()=>fieldProbe(r,r.grid.size));
  }
});

import {refinedProbe} from "./fieldStudy";
it("preserves chart coordinates across nested grids and reports the measured order",()=>{
  for(const domain of ["square","cylinder"] as const){
    const a=runFieldStudy({...input,domain}),b=runFieldStudy({...input,n:32,domain});
    for(const k of [0,23,a.grid.size-1]){
      const old=fieldProbe(a,k),next=refinedProbe(a,k),fresh=fieldProbe(b,next.index);
      assert.deepEqual(next.input,b.input);
      assert.deepEqual([old.u,old.v],[fresh.u,fresh.v]);
    }
    assert.ok(Math.abs(b.convergence.at(-1)!.order!-2)<.05);
    assert.equal(b.convergence.at(-1)!.maxError,b.grid.maxError);
  }
});
