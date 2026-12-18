import { it } from "vitest";
import assert from "node:assert/strict";
import { initial,plotData,readLab,resultFormula,saveLab } from "./kernelLab";
import { defaults,executeMath,local } from "./mathRuntime";
import { parseOperation } from "./mathProviders";

it("derives, plots and cold-reopens the original record without dispatching a new job",async()=>{
  const data=new Map<string,string>();
  const storage={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>data.set(k,v)} as Storage;
  const run=await executeMath(parseOperation(initial.text,initial.method,initial.domain),defaults,local,undefined,new AbortController().signal);
  assert.equal(resultFormula(run),"3*x^2-3");
  assert.equal(plotData(resultFormula(run)!,"real")?.min,-3);
  assert.equal(run.primary.evidence.check.status,"proven");
  saveLab(storage,{input:initial,run});
  assert.equal(readLab(storage)[0].run.primary.jobId,run.primary.jobId);
  assert.ok(data.has("math3d.verification.v1"));
  const k="math3d.kernelLab.v1";
  data.set(k,data.get(k)!.replace("proven","unchecked"));
  assert.throws(()=>readLab(storage),/integrity/);
});
