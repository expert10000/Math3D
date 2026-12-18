import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkBench,checkTests,qualify} from "./acceptance.mjs";

test("rejects skipped, missing and retried acceptance results",()=>{
  const entry={status:"expected",expectedStatus:"passed",results:[{status:"passed"}]};
  const report={errors:[],stats:{unexpected:0,flaky:0},suites:[{specs:[{title:"run",tests:[entry]}]}]};
  checkTests(report,["run"]);
  assert.throws(()=>checkTests(report,["missing"]));
  entry.results.push({status:"passed"});
  assert.throws(()=>checkTests(report,["run"]));
  entry.results=[{status:"skipped"}];
  assert.throws(()=>checkTests(report,["run"]));
  assert.throws(()=>qualify(".","main"));
  assert.throws(()=>qualify(".","0".repeat(40)));
});
test("rejects a corrupted answer even with a passing benchmark label",()=>{
  const report=JSON.parse(readFileSync(new URL("./native-linux-smoke.json",import.meta.url)));
  checkBench(report);
  report.rows[0].actual=["6/5"];
  assert.throws(()=>checkBench(report));
});
