import {describe,expect,it} from "vitest";
import {computeVolumeStatistics} from "./analysis";
import {createCanonicalVolumeFixture,profileVolumeOperation} from "./regression";

describe("Volume performance evidence qualification",()=>{
  it("labels the fast CI proxy and estimated bytes honestly",()=>{
    const grid=createCanonicalVolumeFixture("stress-128",48).grid!;
    const start=performance.now(),stats=computeVolumeStatistics(grid.scalars);
    const profile=profileVolumeOperation("48³ CI proxy","node-cpu",[performance.now()-start],grid.scalars.byteLength*3,1000,"warm",{hardwareClass:"ci-proxy"});
    expect(stats.finiteCount).toBe(48**3);
    expect(profile).toMatchObject({hardwareClass:"ci-proxy",memoryMeasurement:"estimate",memoryBudgetBytes:null,passed:true});
  });
  it("fails latency budgets from p95 rather than hiding tail latency",()=>{
    const profile=profileVolumeOperation("synthetic","cpu",[1,2,2,3,80],1024,20,"cold");
    expect(profile.medianMs).toBe(2);expect(profile.p95Ms).toBe(80);expect(profile.passed).toBe(false);
    expect(profile.hardwareClass).toBe("unclassified");
  });
  it("fails measured RSS budgets independently of time",()=>{
    const profile=profileVolumeOperation("128³","node-cpu",[1,2,3],4096,20,"warm",
      {hardwareClass:"test",memoryMeasurement:"process-max-rss",memoryBudgetBytes:2048});
    expect(profile).toMatchObject({memoryMeasurement:"process-max-rss",passed:false});
    expect(()=>profileVolumeOperation("test","cpu",[1],0,10,"warm",{memoryMeasurement:"process-max-rss"})).toThrow(/RSS/);
    expect(()=>profileVolumeOperation("test","cpu",[1],NaN,10)).toThrow(/budgets/);
    expect(()=>profileVolumeOperation("test","cpu",[],1024,10)).toThrow(/samples/);
  });
});
