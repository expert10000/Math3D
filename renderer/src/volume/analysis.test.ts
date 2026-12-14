import { describe, expect, it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { adaptDenseGridVolume } from "./infrastructure";
import { computeVolumeDerivativeFields, computeVolumeStatistics, computeVolumeIsoStatistics, createVolumeAnalysisIdentity, createVolumeAnalysisResultStore, findVolumeCriticalPoints, getVolumeAnalysisResult, measureThresholdRegion, publishVolumeAnalysis, runVolumeAnalysis } from "./analysis";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { volumeGridIndexToWorld } from "./spatial";

const gridFrom = (dims:[number,number,number],spacing:[number,number,number],fn:(x:number,y:number,z:number)=>number):VolumeGrid=>{const scalars=new Float32Array(dims[0]*dims[1]*dims[2]);for(let z=0;z<dims[2];z+=1)for(let y=0;y<dims[1];y+=1)for(let x=0;x<dims[0];x+=1)scalars[x+dims[0]*(y+dims[1]*z)]=fn(x*spacing[0],y*spacing[1],z*spacing[2]);return{dims,spacing,origin:[0,0,0],scalars};};

describe("volume analysis",()=>{
  it("publishes finite statistics, percentiles, histograms, and correlations",()=>{const stats=computeVolumeStatistics(new Float32Array([1,2,2,4,3,6,Number.NaN,8]),{components:2,histogramBins:3,valueUnits:"K"});expect(stats).toMatchObject({sampleCount:4,finiteCount:3,missingCount:1,minimum:1,maximum:3,mean:2,valueUnits:"K"});expect(stats.percentiles.p50).toBe(2);expect(stats.histogram.reduce((s,b)=>s+b.count,0)).toBe(3);expect(stats.componentCorrelations[0][1]).toBeCloseTo(1,6);});
  it("computes second-order derivatives for a polynomial with physical spacing",()=>{const grid=gridFrom([7,7,7],[0.5,0.25,0.75],(x,y,z)=>x*x+2*y*y+3*z*z+4*x*y);const fields=computeVolumeDerivativeFields(grid);const i=3+7*(3+7*3);expect(Array.from(fields.gradient.slice(i*3,i*3+3))).toEqual(expect.arrayContaining([expect.closeTo(6,4),expect.closeTo(9,4),expect.closeTo(13.5,4)]));expect(Array.from(fields.hessian.slice(i*6,i*6+6))).toEqual(expect.arrayContaining([expect.closeTo(2,4),expect.closeTo(4,4),expect.closeTo(6,4),expect.closeTo(4,4)]));expect(fields.laplacian[i]).toBeCloseTo(12,4);expect(fields.validMask.reduce((s,v)=>s+v,0)).toBe(343);expect(fields.boundaryMask[0]).toBe(1);expect(fields.method).toMatchObject({source:"sampled-finite-difference",stencilOrder:2});});
  it("finds the stationary candidate of a sampled sphere SDF and handles constant/ramp fields",()=>{const sphere=gridFrom([7,7,7],[1,1,1],(x,y,z)=>(x-3)**2+(y-3)**2+(z-3)**2);const derivatives=computeVolumeDerivativeFields(sphere);const points=findVolumeCriticalPoints(sphere,derivatives,1e-5);expect(points).toContainEqual(expect.objectContaining({voxel:[3,3,3],classification:"minimum-candidate"}));const ramp=computeVolumeDerivativeFields(gridFrom([5,5,5],[2,3,4],(x,y,z)=>2*x-3*y+0.5*z));const i=2+5*(2+5*2);expect(Array.from(ramp.gradient.slice(i*3,i*3+3))).toEqual(expect.arrayContaining([expect.closeTo(2,5),expect.closeTo(-3,5),expect.closeTo(.5,5)]));expect(ramp.laplacian[i]).toBeCloseTo(0,5);const constant=computeVolumeStatistics(new Float32Array(8).fill(5));expect(constant.standardDeviation).toBe(0);});
  it("measures region volume, centroid, bounds, contact, connectivity and iso crossings",()=>{const grid=gridFrom([3,3,3],[2,3,4],(x,y,z)=>(x===2&&y===3&&z===4)||(x===4&&y===3&&z===4)?1:0);const region=measureThresholdRegion(grid,.5,1,6);expect(region.voxelCount).toBe(2);expect(region.physicalVolume).toBe(48);expect(region.components).toHaveLength(1);expect(region.centroid).toEqual([3,3,4]);expect(region.surfaceContactArea).toBe(80);expect(computeVolumeIsoStatistics(grid,.5).crossingEdgeCount).toBeGreaterThan(0);});
  it("keeps dense fields behind managed handles and stales prior revisions in shared history",()=>{const data=gridFrom([5,5,5],[1,1,1],(x,y,z)=>x+y+z);const tracker=new Map();const make=(label:string,now:number)=>adaptDenseGridVolume({id:"analysis-fixture",label,sourceLabel:label,dataset:{kind:"volume",grid:data},grid:data,tracker,now});const buffers=createVolumeTypedArrayStore();let resultStore=createVolumeAnalysisResultStore();const v1=make("v1",1);const summary=runVolumeAnalysis({volume:v1,grid:data,store:buffers,threshold:5,now:2});expect(buffers.has(summary.derivatives.gradient)).toBe(true);resultStore=publishVolumeAnalysis(resultStore,v1,summary,3);expect(getVolumeAnalysisResult(resultStore,createVolumeAnalysisIdentity(v1),"volume-statistics")?.state).toBe("ready");data.scalars[0]=99;const v2=make("v2",4);const summary2=runVolumeAnalysis({volume:v2,grid:data,store:buffers,threshold:5,now:5});resultStore=publishVolumeAnalysis(resultStore,v2,summary2,6);expect(Object.values(resultStore.entries).some(entry=>entry.identity.volumeRevision===1&&entry.state==="stale")).toBe(true);expect(JSON.stringify(resultStore.entries)).not.toContain("gradientMagnitude\":[");});
});


describe("critical candidates classified by the full Hessian", () => {
  function sample(field: (x: number, y: number, z: number) => number, rotated = false): VolumeGrid {
    const c = Math.SQRT1_2;
    const grid: VolumeGrid = {
      dims: [5, 5, 5], spacing: [1, 1, 1], scalars: new Float64Array(125),
      origin: rotated ? [0, -4 * c, -2] : [-2, -2, -2],
      direction: rotated ? [c, -c, 0, c, c, 0, 0, 0, 1] : undefined,
    };
    for (let z = 0; z < 5; z++) for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      grid.scalars[x + 5 * (y + 5 * z)] = field(...volumeGridIndexToWorld(grid, [x, y, z]));
    }
    return grid;
  }

  it.each([false, true])("finds exactly one saddle in the mixed quadratic (rotated grid %s)", rotated => {
    // The xy block has eigenvalues -2 and 6 even though both diagonals are +2.
    const grid = sample((x, y, z) => x * x + y * y + z * z + 4 * x * y, rotated);
    const fields = computeVolumeDerivativeFields(grid);
    expect(Array.from(fields.hessian.slice(62 * 6, 63 * 6))).toEqual([2, 2, 2, 4, 0, 0]);
    expect(findVolumeCriticalPoints(grid, fields, 1e-5)).toEqual([
      expect.objectContaining({ voxel: [2, 2, 2], world: [0, 0, 0], classification: "saddle-candidate" }),
    ]);
  });

  it("distinguishes definite curvature from semidefinite and unresolved near-zero curvature", () => {
    for (const [field, expected] of [
      [(x: number, y: number, z: number) => x * x + y * y + z * z + x * y, "minimum-candidate"],
      [(x: number, y: number, z: number) => 0.5 * x * x + y * y + 50 * z * z + x * y + 5 * x * z + 2 * y * z,
        "minimum-candidate"],
      [(x: number, y: number, z: number) => -(x * x + y * y + z * z + x * y), "maximum-candidate"],
      [(x: number, y: number, z: number) => (x + y) ** 2 + z * z, "degenerate"],
      [(x: number, y: number, z: number) => x * x + y * y + 1e-8 * z * z, "degenerate"],
      [(x: number, y: number, z: number) => x * x - y * y + 1e-8 * z * z, "saddle-candidate"],
    ] as const) {
      const grid = sample(field);
      const points = findVolumeCriticalPoints(grid, computeVolumeDerivativeFields(grid), 1e-5);
      expect(points.find(point => point.voxel.every(index => index === 2))?.classification).toBe(expected);
    }
  });

  it("keeps the curvature classification under large changes of scalar scale", () => {
    for (const scale of [1e-30, 1e30]) {
      const grid = sample((x, y, z) => scale * (x * x + y * y + z * z + 4 * x * y));
      const points = findVolumeCriticalPoints(grid, computeVolumeDerivativeFields(grid), 0);
      expect(points.map(point => point.classification)).toEqual(["saddle-candidate"]);
    }
  });
});

describe("world-space derivative correctness", () => {
  it("uses one-sided mixed stencils at every boundary voxel", () => {
    const grid = gridFrom([5,5,5], [.5,2,3], (x,y,z) => x*y + 2*x*z + 3*y*z);
    const fields = computeVolumeDerivativeFields(grid);
    for (let i = 0; i < grid.scalars.length; i++) {
      expect(fields.validMask[i]).toBe(1);
      expect(Array.from(fields.hessian.slice(i*6+3, i*6+6))).toEqual([1,2,3]);
    }
  });
  it.each([[0,-1,0,1,0,0,0,0,1], [1,.5,0,0,1,0,0,0,1]])("transforms derivatives into world coordinates", (...direction: number[]) => {
    const grid = gridFrom([5,5,5], [1,1,1], () => 0);
    grid.direction = direction as NonNullable<VolumeGrid["direction"]>;
    for(let z=0;z<5;z++) for(let y=0;y<5;y++) for(let x=0;x<5;x++) {
      const wx = direction[0]*x + direction[1]*y + direction[2]*z;
      const wy = direction[3]*x + direction[4]*y + direction[5]*z;
      const wz = direction[6]*x + direction[7]*y + direction[8]*z;
      grid.scalars[x+5*(y+5*z)] = wx*wx + 2*wy*wy + 3*wz*wz + wx*wy;
    }
    const fields = computeVolumeDerivativeFields(grid);
    for(let i=0;i<125;i++) {
      expect(fields.validMask[i]).toBe(1);
      expect(Array.from(fields.hessian.slice(i*6,i*6+6))).toEqual([2,4,6,1,0,0]);
      expect(fields.laplacian[i]).toBe(12);
    }
    const i=62, wx=direction[0]*2+direction[1]*2, wy=direction[3]*2+direction[4]*2;
    expect(Array.from(fields.gradient.slice(i*3,i*3+3))).toEqual([2*wx+wy,4*wy+wx,12]);
  });
  it("retains signed spacing and does not rotate analytic world derivatives twice", () => {
    const grid = gridFrom([5,5,5], [-1,1,1], (x,y,z) => x*y+z*z);
    const fields = computeVolumeDerivativeFields(grid);
    expect(fields.gradient[62*3]).toBe(2);
    expect(fields.hessian[62*6+3]).toBe(1);
    grid.direction = [0,-1,0,1,0,0,0,0,1];
    const exact = computeVolumeDerivativeFields(grid, { analytic: () => ({gradient:[1,2,3],hessian:[2,4,6,1,2,3]}) });
    expect(Array.from(exact.gradient.slice(0,3))).toEqual([1,2,3]);
    expect(Array.from(exact.hessian.slice(0,6))).toEqual([2,4,6,1,2,3]);
  });
});


describe("compact statistics with exact percentiles",()=>{
  it("preserves Float64 distinctions, input order and population variance",()=>{
    const base=2**40,values=new Float64Array([base+3,base,NaN,base+2,base+1]);
    const original=values.slice(),stats=computeVolumeStatistics(values,{histogramBins:3});
    expect(values).toEqual(original);
    expect(stats).toMatchObject({sampleCount:5,finiteCount:4,missingCount:1,mean:base+1.5});
    expect(stats.standardDeviation).toBeCloseTo(Math.sqrt(1.25),12);
    expect(stats.percentiles.p50).toBe(base+1.5);
    expect(stats.histogram.reduce((sum,bin)=>sum+bin.count,0)).toBe(4);
  });
  it("uses pairwise finite samples and retains undefined constant correlations",()=>{
    const stats=computeVolumeStatistics(new Float64Array([1,5,7, 2,3,7, 3,1,7, NaN,-1,7, 5,NaN,7]),{components:3});
    expect(stats.finiteCount).toBe(4);
    expect(stats.componentCorrelations[0][1]).toBeCloseTo(-1,12);
    expect(stats.componentCorrelations[1][0]).toBeCloseTo(-1,12);
    expect(stats.componentCorrelations[0][2]).toBeNaN();
    expect(stats.componentCorrelations[2][2]).toBe(1);
  });
  it("keeps constant and empty histogram ranges valid",()=>{
    const constant=computeVolumeStatistics(new Float32Array(100).fill(5),{histogramBins:4});
    expect(constant.percentiles).toEqual({p01:5,p05:5,p25:5,p50:5,p75:5,p95:5,p99:5});
    expect(constant.histogram.every(bin=>bin.min===5&&bin.max===5)).toBe(true);
    expect(constant.histogram.reduce((sum,bin)=>sum+bin.count,0)).toBe(100);
    const empty=computeVolumeStatistics(new Float32Array([NaN,Infinity]));
    expect(empty).toMatchObject({finiteCount:0,missingCount:2,mean:null,standardDeviation:null,minimum:null,maximum:null,histogram:[]});
    expect(empty.percentiles.p50).toBeNull();
  });
});


it("does not turn finite-range arithmetic overflow into zero variance or lost counts",()=>{
  const huge=computeVolumeStatistics(new Float64Array([1e308,-1e308]),{histogramBins:4});
  expect(huge.mean).toBe(0);expect(huge.standardDeviation).toBeNull();
  expect(huge.histogram.reduce((sum,bin)=>sum+bin.count,0)).toBe(2);
  expect(huge.histogram.every(bin=>Number.isFinite(bin.min)&&Number.isFinite(bin.max)&&bin.min<=bin.max)).toBe(true);
  const tiny=computeVolumeStatistics(new Float64Array([0,Number.MIN_VALUE]),{histogramBins:4});
  expect(tiny.histogram.reduce((sum,bin)=>sum+bin.count,0)).toBe(2);
});


it("keeps correlations invariant under large common Float64 offsets",()=>{
  const samples=[3,5,0,1,2,4,1,2],shifted=samples.map((v,i)=>v+(i%2 ? -(2**41) : 2**40));
  const reference=computeVolumeStatistics(samples,{components:2});
  const actual=computeVolumeStatistics(new Float64Array(shifted),{components:2});
  expect(actual.componentCorrelations[0][1]).toBeCloseTo(reference.componentCorrelations[0][1],12);
  expect(actual.standardDeviation).toBeCloseTo(reference.standardDeviation!,12);
});
