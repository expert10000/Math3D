import {it} from "vitest";
import assert from "node:assert/strict";
import {parseJourney,runJourney,examples} from "./mathJourney";
import {evidenceReport} from "./mathReport";
it("exports checked results, source and CSV jobs and refuses modified evidence",async()=>{
  const a=await runJourney(parseJourney(examples.algebra));
  const {md,csv}=evidenceReport(a);
  assert.ok(md.includes(a.manifest.sourceHash)&&md.includes("proven")&&md.includes("replay receipt.json"));
  assert.ok(csv.includes(a.records[1].run!.primary.jobId));
  assert.equal(csv.split("\r\n").length,a.records.length+1);
  a.records[1].value=["7"];
  assert.throws(()=>evidenceReport(a));
});
