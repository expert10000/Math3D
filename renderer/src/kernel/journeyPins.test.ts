import {it} from "vitest";
import assert from "node:assert/strict";
import {examples,parseJourney,runJourney} from "./mathJourney";
import {openPinnedJourney,pinJourney} from "./journeyPins";

it("replays a multi-step Project with new jobs and a parent, rejecting damaged resources",async()=>{
  const receipt=await runJourney(parseJourney(examples.algebra));
  const first=openPinnedJourney(pinJourney(receipt).raw);
  assert.equal(first.parent,null);
  const next=pinJourney(await runJourney(first.journey,{replay:first.manifest}),first.id);
  assert.deepEqual(next.manifest,first.manifest);
  assert.notEqual(next.id,first.id);
  assert.equal(next.parent,first.id);
  assert.throws(()=>openPinnedJourney(first.raw.replace("math-run:","math-run:0")));
  const source=receipt.records[1].run!.source;
  assert.throws(()=>pinJourney({...receipt,records:receipt.records.map((r,i)=>i===1?
    {...r,run:{...r.run!,source:{...source,generation:source.generation+1}}}:r)}));
});
it("blocks source and version drift but permits an explicit fresh child",async()=>{
  const pin=pinJourney(await runJourney(parseJourney(examples.algebra)));
  const inventory={native:{available:true,version:"2"}};
  await assert.rejects(runJourney({...pin.journey,revision:2},{replay:pin.manifest}),/source/);
  await assert.rejects(runJourney(pin.journey,{inventory,replay:pin.manifest}),/version/);
  const drift=structuredClone(pin.manifest);
  drift.results[1].comparison="wolfram@old";
  await assert.rejects(runJourney(pin.journey,{replay:drift}),/comparison version/);
  const next=pinJourney(await runJourney(pin.journey,{inventory}),pin.id);
  assert.equal(next.manifest.backendVersion,"2");
  assert.equal(next.parent,pin.id);
});
