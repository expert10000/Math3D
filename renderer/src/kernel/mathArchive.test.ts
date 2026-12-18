import {it} from "vitest";
import assert from "node:assert/strict";
import {examples,parseJourney,runJourney} from "./mathJourney";
import {auditReceipt} from "./mathArchive";
import {local} from "./mathRuntime";
it("checks archived jobs and detects provider drift and corruption",async()=>{
  const a=JSON.parse(JSON.stringify(await runJourney(parseJourney(examples.algebra))));
  assert.equal(auditReceipt(a,local).checked,2);
  assert.equal(auditReceipt(a,{}).status,"Unavailable");
  assert.equal(auditReceipt(a,{native:{version:"2",available:true}}).status,"Version changed");
  a.records[1].run.primary.output.value=["4"];
  assert.throws(()=>auditReceipt(a,local));
});
