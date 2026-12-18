import { it } from "vitest";
import assert from "node:assert/strict";
import { compareProviders, agreement } from "./providerComparison";
import { defaults,local } from "./mathRuntime";
import { parseOperation } from "./mathProviders";
import { traceAlgorithm,replay,algorithms } from "./algorithmTrace";

it("replays real traces and rejects a tampered hash",()=>{
  for (const method of algorithms) {
    const trace=traceAlgorithm(method==="simplify"?"sqrt(x^2)":"x^2-1",method,"real");
    assert.match(replay(trace),/^verified/);
    assert.match(replay({...trace,traceHash:"sha256:0" as never}),/^invalid/);
  }
});
it("pins distinct jobs, keeps disagreement and marks missing engines unavailable",async()=>{
  const ready={version:"fixture",available:true};
  const rows=await compareProviders(parseOperation("x^2","differentiate","real"),defaults,
    {...local,python:ready,sage:ready,wolfram:ready},
    {probe:async()=>ready,cancel:async()=>{},run:async p=>["0",p==="sage"?"3":"2"]},new AbortController().signal);
  assert.deepEqual(rows.map(r=>r.result.status),["proven","discrepant","proven","unavailable"]);
  assert.equal(rows[1].comparison?.status,"discrepant");
  assert.equal(rows[2].comparison?.status,"proven");
  assert.equal(agreement(rows[0].run!,rows[0].run!).status,"inconclusive");
  assert.equal(new Set(rows.flatMap(r=>r.run?[r.run.primary.jobId]:[])).size,3);
});
