import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {computeVolumeStatistics} from "../renderer/src/volume/analysis";
import {createCanonicalVolumeFixture,profileVolumeOperation} from "../renderer/src/volume/regression";

const dimension = Number(process.argv[2]), passes = Number(process.argv[3]);
assert([128,256].includes(dimension) && Number.isInteger(passes) && passes >= 3 && passes <= 20);
assert.equal(typeof global.gc,"function","Profile children require --expose-gc.");
const baselineRssBytes = process.memoryUsage().rss;
const started = performance.now();
const fixture = createCanonicalVolumeFixture(dimension === 128 ? "stress-128" : "stress-256");
const grid = fixture.grid!;
assert.deepEqual(grid.dims,[dimension,dimension,dimension]);
const fixtureCreationMs = performance.now()-started;
const probeIndices = [0,Math.floor(grid.scalars.length/2),grid.scalars.length-1];
const probes = probeIndices.map(i=>grid.scalars[i]);
global.gc!();
const fixtureRssBytes = process.memoryUsage().rss;
let last: ReturnType<typeof computeVolumeStatistics>;
const measure = () => {
  global.gc!();
  const start = performance.now();
  last = computeVolumeStatistics(grid.scalars,{histogramBins:64});
  return performance.now()-start;
};
const coldMs = measure(), warmMs: number[] = [];
for(let i=0;i<passes;i++) warmMs.push(measure());
assert.equal(last!.finiteCount,dimension**3);
assert.equal(last!.minimum,fixture.expected.minimum);
assert.equal(last!.maximum,fixture.expected.maximum);
assert.equal(last!.missingCount,0);
assert(Number.isFinite(last!.mean) && Number.isFinite(last!.standardDeviation));
assert(last!.mean! >= last!.minimum! && last!.mean! <= last!.maximum! && last!.standardDeviation! > 0);
assert.equal(last!.componentCorrelations[0][0],1);
assert.equal(last!.histogram.reduce((sum,bin)=>sum+bin.count,0),dimension**3);
assert.deepEqual(probeIndices.map(i=>grid.scalars[i]),probes);
const peakWorkingSetBytes = process.resourceUsage().maxRSS * 1024;
const budgets = dimension === 128 ? {budgetMs:2000,memoryBudgetBytes:256*1024*1024} : {budgetMs:12000,memoryBudgetBytes:512*1024*1024};
const override = process.argv[4] ? Number(process.argv[4]) : null;
assert(override == null || Number.isFinite(override) && override > 0);
if(override != null) budgets.budgetMs = override;
const profile = profileVolumeOperation(fixture.id,"node-cpu-statistics",warmMs,peakWorkingSetBytes,budgets.budgetMs,"warm",
  {hardwareClass:"observed-local-node-cpu",memoryMeasurement:"process-max-rss",memoryBudgetBytes:budgets.memoryBudgetBytes});
process.stdout.write(JSON.stringify({fixture:fixture.id,dimensions:grid.dims,voxelCount:grid.scalars.length,inputBytes:grid.scalars.byteLength,
  fixtureCreationMs,coldMs,warmMs,baselineRssBytes,fixtureRssBytes,profile,finalMemory:process.memoryUsage(),
  correctness:{finiteCount:last!.finiteCount,missingCount:last!.missingCount,minimum:last!.minimum,maximum:last!.maximum,
    mean:last!.mean,standardDeviation:last!.standardDeviation,histogramCount:last!.histogram.reduce((sum,bin)=>sum+bin.count,0),sourceProbesUnchanged:true}}));
