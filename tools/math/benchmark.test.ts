import {it} from "vitest";
import assert from "node:assert/strict";
import {benchmark,corpus,csv} from "./benchmark";

it("rejects a corrupt reference without publishing percentiles",async()=>{
  const report=await benchmark(2,[{...corpus[0],expected:["1"]}]);
  assert.equal(report.rows[0].status,"failed");
  assert.ok(!("medianMs" in report.rows[0]));
  assert.match(csv(report),/failed/);
  assert.equal((await benchmark(2,corpus,"sage")).rows[0].status,"unavailable");
  await assert.rejects(benchmark(1));
});
