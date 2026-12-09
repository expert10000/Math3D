import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const run=(...args)=>spawnSync(process.execPath,["scripts/profile-volume-v1.mjs",...args],{cwd:root,encoding:"utf8",windowsHide:true,timeout:60000});
test("rejects invalid profiling requests before allocating stress data",()=>{
  const result=run("--dimension","512");
  assert.notEqual(result.status,0);assert.match(result.stderr,/dimensions 128 or 256/);
});
test("persists measured failure evidence and returns a failing exit status",()=>{
  const temporary=mkdtempSync(path.join(os.tmpdir(),"math3d-volume-profile-test-"));
  try {
    const output=path.join(temporary,"failed.json");
    const result=run("--dimension","128","--samples","3","--budget-ms","0.000001","--output",output);
    assert.equal(result.error,undefined);assert.equal(result.status,1,result.stderr);
    const report=JSON.parse(readFileSync(output,"utf8"));
    assert.equal(report.passed,false);assert.equal(report.cases.length,1);
    assert.deepEqual(report.cases[0].dimensions,[128,128,128]);assert.equal(report.cases[0].voxelCount,128**3);
    assert.equal(report.cases[0].profile.passed,false);
    assert.equal(report.cases[0].profile.memoryMeasurement,"process-max-rss");
    assert(report.cases[0].profile.peakWorkingSetBytes>0);
    assert(report.cases[0].profile.p95Ms>report.cases[0].profile.budgetMs);
    assert.equal(report.method.budgetOverrideMs,.000001);
    assert.equal(report.cases[0].correctness.histogramCount,128**3);
  } finally {
    assert.equal(path.dirname(path.resolve(temporary)),path.resolve(os.tmpdir()));
    assert(path.basename(temporary).startsWith("math3d-volume-profile-test-"));
    rmSync(temporary,{recursive:true,force:true});
  }
});
