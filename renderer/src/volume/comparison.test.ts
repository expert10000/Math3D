import { describe,expect,it } from "vitest";
import type { VolumeGrid } from "../scene/datasets";
import { adaptDenseGridVolume } from "./infrastructure";
import { compareVolumeLabels, compareVolumes, createVolumeComparisonResultStore, getVolumeComparisonResult, publishVolumeComparison, VOLUME_COMPARISON_CHANGE_MASK } from "./comparison";
import { connectedComponentsLabelMap, thresholdVolumeMask } from "./segmentation";
import { createVolumeTypedArrayStore } from "./typedArrayStore";
import { publishVolumeComparisonEvidence } from "./comparisonPublication";
const grid=(dims:[number,number,number],fn:(x:number,y:number,z:number)=>number,origin:[number,number,number]=[0,0,0]):VolumeGrid=>{const scalars=new Float32Array(dims[0]*dims[1]*dims[2]);for(let z=0;z<dims[2];z++)for(let y=0;y<dims[1];y++)for(let x=0;x<dims[0];x++)scalars[x+dims[0]*(y+dims[1]*z)]=fn(x,y,z);return{dims,scalars,origin,spacing:[1,1,1]};};
const volume=(id:string,data:VolumeGrid)=>adaptDenseGridVolume({id,label:id,sourceLabel:id,dataset:{kind:"volume",grid:data},grid:data,tracker:new Map()});
describe("Volume comparison",()=>{
 it("rejects truncated categorical payloads before producing overlap counts",()=>{
  const data=grid([3,1,1],x=>x); const labels=connectedComponentsLabelMap(thresholdVolumeMask(data,.5));
  expect(()=>compareVolumeLabels(labels,{...labels,data:labels.data.slice(0,2)})).toThrow(/payloads/);
 });
 it("produces exact zero metrics and managed fields for identity comparison",()=>{const data=grid([3,3,3],(x,y,z)=>x+2*y+3*z);const object=volume("same",data);const store=createVolumeTypedArrayStore();const result=compareVolumes({a:{volume:object,grid:data},b:{volume:object,grid:data},alignment:"exact-grid",store});expect(result.metrics).toMatchObject({signedMeanDifference:0,absoluteMeanDifference:0,changedVoxelCount:0,correlation:1});expect(result.metrics.norms).toEqual({l1:0,l2:0,linfinity:0,rmse:0});expect(store.has(result.fields.signedDifference)).toBe(true);});
 it("matches known offset and scale metrics",()=>{const a=grid([2,2,2],(x,y,z)=>1+x+y+z);const b=grid([2,2,2],(x,y,z)=>2*(1+x+y+z)+3);const result=compareVolumes({a:{volume:volume("a",a),grid:a},b:{volume:volume("b",b),grid:b},alignment:"exact-grid",store:createVolumeTypedArrayStore(),changeThreshold:5});expect(result.metrics.signedMeanDifference).toBe(5.5);expect(result.metrics.absoluteMeanDifference).toBe(5.5);expect(result.metrics.norms.linfinity).toBe(7);expect(result.metrics.correlation).toBeCloseTo(1,6);expect(result.metrics.changedVoxelCount).toBe(4);});
 it("requires explicit alignment and resamples a linear fixture in world space",()=>{const a=grid([3,2,2],x=>x);const b=grid([4,2,2],x=>x-1,[-1,0,0]);expect(()=>compareVolumes({a:{volume:volume("a",a),grid:a},b:{volume:volume("b",b),grid:b},alignment:"exact-grid",store:createVolumeTypedArrayStore()})).toThrow(/incompatible/);const result=compareVolumes({a:{volume:volume("a",a),grid:a},b:{volume:volume("b",b),grid:b},alignment:"resample-b-to-a",store:createVolumeTypedArrayStore()});expect(result.metrics.norms.linfinity).toBe(0);expect(result.provenance).toMatchObject({alignmentPolicy:"resample-b-to-a",interpolation:"trilinear"});});
 it("uses confusion and overlap metrics for categorical labels and refuses interpolation",()=>{const ga=grid([3,1,1],x=>x<2?1:0);const gb=grid([3,1,1],x=>x>0?1:0);const a=connectedComponentsLabelMap(thresholdVolumeMask(ga,.5));const b=connectedComponentsLabelMap(thresholdVolumeMask(gb,.5));const result=compareVolumeLabels(a,b);expect(result).toMatchObject({totalVoxels:3,unchangedVoxels:1,changedVoxels:2});expect(result.labels[0]).toMatchObject({label:1,intersection:1,union:3});expect(result.labels[0].dice).toBe(.5);expect(()=>compareVolumeLabels(a,b,"resample-b-to-a")).toThrow(/forbidden/);});
 it("publishes both revisions and resampling provenance through shared result history",()=>{const a=grid([2,2,2],x=>x);const b=grid([2,2,2],x=>x+1);const va=volume("a",a),vb=volume("b",b);const summary=compareVolumes({a:{volume:va,grid:a},b:{volume:vb,grid:b},alignment:"exact-grid",store:createVolumeTypedArrayStore(),now:10});let results=createVolumeComparisonResultStore();results=publishVolumeComparison(results,va,vb,summary);expect(getVolumeComparisonResult(results,va,vb)?.payload?.provenance.volumeA.id).toBe("a");expect(results.history).toHaveLength(1);expect(JSON.stringify(results)).not.toContain("signedDifference\":[");});
});


it("compares Float64 scalar samples without rounding before differences", () => {
  const a = {...grid([2,2,2], () => 0), scalars:new Float64Array(8).fill(16777217)};
  const b = {...a,scalars:new Float64Array(8).fill(16777218)};
  const store = createVolumeTypedArrayStore();
  const result = compareVolumes({a:{volume:volume("double-a",a),grid:a},b:{volume:volume("double-b",b),grid:b},alignment:"exact-grid",store});
  expect(result.metrics.signedMeanDifference).toBe(1);
  expect(result.metrics.norms.rmse).toBe(1);
  expect(store.get(result.fields.alignedB)).toBeInstanceOf(Float64Array);
  expect(store.get(result.fields.signedDifference)).toEqual(new Float64Array(8).fill(1));
});

describe("Volume Compare Float64 difference norms", () => {
  const compare = (aValues: Float64Array, bValues: Float64Array) => {
    const aGrid: VolumeGrid = { dims: [2, 2, 2], scalars: aValues };
    const bGrid: VolumeGrid = { dims: [2, 2, 2], scalars: bValues };
    const a = volume("difference-a", aGrid), b = volume("difference-b", bGrid);
    const store = createVolumeTypedArrayStore();
    const summary = compareVolumes({ a: { volume: a, grid: aGrid }, b: { volume: b, grid: bGrid },
      alignment: "exact-grid", store });
    const evidence = publishVolumeComparisonEvidence(a, b, { aKey: a.identity.key, bKey: b.identity.key, summary });
    return { summary, evidence, signed: store.get(summary.fields.signedDifference) };
  };

  it.each([1e-170, 1e200])("retains the signed field and finite norms for a uniform difference of %s", offset => {
    const { summary, evidence, signed } = compare(new Float64Array(8), new Float64Array(8).fill(offset));
    expect(signed).toEqual(new Float64Array(8).fill(offset));
    expect(summary.metrics.norms.rmse).toBe(offset);
    expect(summary.metrics.norms.l2! / offset).toBeCloseTo(Math.sqrt(8), 14);
    expect(summary.metrics.normsOutsideRange).toEqual([]);
    expect(JSON.parse(evidence.reportJson!).comparison.metrics.norms).toEqual(summary.metrics.norms);
    expect(evidence.csv).toContain(`"rmse","${offset}"`);
  });

  it("preserves finite means and RMSE when norms over the entire grid are unrepresentable", () => {
    const offset = 1e308;
    const { summary, evidence } = compare(new Float64Array(8), new Float64Array(8).fill(offset));
    expect(summary.metrics).toMatchObject({
      norms: { l1: null, l2: null, linfinity: offset, rmse: offset },
      normsOutsideRange: ["l1", "l2"], signedMeanDifference: offset, absoluteMeanDifference: offset,
    });
    expect(evidence.csv).toContain('"l2",""');
    expect(JSON.parse(evidence.reportJson!).comparison.metrics.norms).toEqual(summary.metrics.norms);
  });

  it("can still measure RMS for a sparse difference that exceeds the range of a single sample", () => {
    const a = Float64Array.of(-1e308, 0, 0, 0, 0, 0, 0, 0);
    const b = Float64Array.of(1e308, 0, 0, 0, 0, 0, 0, 0);
    const { summary, signed } = compare(a, b);
    expect(summary.metrics.finitePairCount).toBe(8);
    expect(summary.metrics.norms).toMatchObject({ l1: null, l2: null, linfinity: null });
    expect(summary.metrics.norms.rmse! / 1e308).toBeCloseTo(Math.SQRT1_2, 14);
    expect(signed?.[0]).toBeNaN();
  });

  it("preserves a finite signed mean after opposite large differences cancel", () => {
    const b = Float64Array.of(1e308, -1e308, 1e-170, 0, 0, 0, 0, 0);
    const { summary } = compare(new Float64Array(8), b);
    expect(summary.metrics.signedMeanDifference).toBe(1e-170 / 8);
  });
});

it("preserves valid pairs when resampling beside a missing corner", () => {
  const a: VolumeGrid = { dims: [2, 2, 2], spacing: [0.5, 1, 1],
    scalars: Float64Array.of(0, 0.5, 10, 10.5, 100, 100.5, 110, 110.5) };
  const b: VolumeGrid = { dims: [2, 2, 2], spacing: [1, 1, 1],
    scalars: Float64Array.of(0, 1, 10, 11, 100, 101, 110, NaN) };
  const store = createVolumeTypedArrayStore();
  const result = compareVolumes({ a: { volume: volume("a", a), grid: a }, b: { volume: volume("b", b), grid: b },
    alignment: "resample-b-to-a", store });
  expect(result.metrics).toMatchObject({ finitePairCount: 7, missingPairCount: 1, changedVoxelCount: 0, norms: { rmse: 0 } });
  expect(store.get(result.fields.alignedB)).toEqual(Float64Array.of(0, 0.5, 10, 10.5, 100, 100.5, 110, NaN));
  expect(store.get(result.fields.signedDifference)).toEqual(Float64Array.of(0, 0, 0, 0, 0, 0, 0, NaN));
  expect(store.get(result.fields.changeMask)).toEqual(Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 2));
});

describe("Volume Compare overlap coverage", () => {
  const compareShift = (shift: number, identical = false) => {
    const aGrid = grid([2, 2, 2], () => 10), bGrid = grid([2, 2, 2], (_x, y) => identical ? 10 : 10 + 2 * y, [shift, 0, 0]);
    const a = volume("coverage-a", aGrid), b = volume("coverage-b", bGrid);
    const store = createVolumeTypedArrayStore();
    const summary = compareVolumes({ a: { volume: a, grid: aGrid }, b: { volume: b, grid: bGrid },
      alignment: "resample-b-to-a", changeThreshold: 1, store });
    const evidence = publishVolumeComparisonEvidence(a, b, { aKey: a.identity.key, bKey: b.identity.key, summary });
    return { summary, evidence, mask: store.get(summary.fields.changeMask) };
  };

  it("exports zero coverage and withholds metrics when the aligned grids have no finite pairs", () => {
    const { summary, evidence, mask } = compareShift(10);
    expect(summary.metrics).toMatchObject({
      finitePairCount: 0, missingPairCount: 8, finitePairFraction: 0,
      norms: { l1: null, l2: null, linfinity: null, rmse: null },
      changedFraction: null, unavailableReason: "No finite A/B pairs on the comparison grid.",
    });
    expect(mask).toEqual(new Uint8Array(8).fill(VOLUME_COMPARISON_CHANGE_MASK.unpaired));
    expect(JSON.parse(evidence.reportJson!).comparison).toMatchObject({
      metrics: summary.metrics, provenance: { changeMaskCodes: { unchanged: 0, changed: 1, unpaired: 2 } },
    });
    for (const field of ["l1", "l2", "linfinity", "rmse", "changedFraction"]) expect(evidence.csv).toContain(`"${field}",""`);
    expect(evidence.csv).toContain('"finitePairFraction","0"');
    expect(evidence.csv).toContain('"metricsUnavailableReason","No finite A/B pairs on the comparison grid."');
  });

  it("records the three mask classes and computes the change rate among finite pairs", () => {
    const { summary, mask } = compareShift(1);
    expect(summary.metrics).toMatchObject({ finitePairCount: 4, missingPairCount: 4, finitePairFraction: 0.5,
      changedVoxelCount: 2, unchangedVoxelCount: 2, changedFraction: 0.5, unavailableReason: null });
    expect(summary.metrics.norms.rmse).toBeCloseTo(Math.SQRT2);
    expect(mask).toEqual(Uint8Array.of(2, 0, 2, 1, 2, 0, 2, 1));
  });

  it("preserves genuine zero differences when all pairs are finite", () => {
    const { summary, mask } = compareShift(0, true);
    expect(summary.metrics).toMatchObject({ finitePairCount: 8, missingPairCount: 0, finitePairFraction: 1,
      changedVoxelCount: 0, unchangedVoxelCount: 8, changedFraction: 0, unavailableReason: null,
      norms: { l1: 0, l2: 0, linfinity: 0, rmse: 0 } });
    expect(mask).toEqual(new Uint8Array(8));
  });
});

describe("Volume Compare Pearson correlation", () => {
  const ramp = [0, 1, 7, 3, 4, 5, 8, 2];
  const compare = (valuesA: number[], valuesB: number[]) => {
    const a: VolumeGrid = { dims: [2, 2, 2], scalars: Float64Array.from(valuesA) };
    const b: VolumeGrid = { dims: [2, 2, 2], scalars: Float64Array.from(valuesB) };
    return compareVolumes({ a: { volume: volume("pearson-a", a), grid: a }, b: { volume: volume("pearson-b", b), grid: b },
      alignment: "exact-grid", store: createVolumeTypedArrayStore() });
  };

  it.each([2 ** 26, 2 ** 40])("preserves positive and negative correlation at Float64 offset %s", offset => {
    for (const sign of [-1, 1]) {
      const { metrics, provenance } = compare(ramp.map(value => offset + value), ramp.map(value => offset + 20 + sign * value));
      expect(metrics.finitePairCount).toBe(8);
      expect(metrics.correlation).toBeCloseTo(sign, 14);
      expect(provenance.correlation).toEqual({ method: "centered-scaled-pearson", unavailableReason: null });
    }
  });

  it("uses only pairwise finite samples, including for the normalization ranges", () => {
    const base = 2 ** 40;
    const { metrics } = compare([base + 1, base + 2, base + 3, base + 4, NaN, 1e300, -1e300, NaN],
      [base + 1, base + 1, base + 1, base + 2, 1e300, Infinity, NaN, NaN]);
    expect(metrics).toMatchObject({ finitePairCount: 4, missingPairCount: 4 });
    expect(metrics.correlation).toBeCloseTo(Math.sqrt(3 / 5), 14);
  });

  it("withholds correlation for a constant operand or fewer than two pairs", () => {
    const identical = compare(Array(8).fill(5), Array(8).fill(5));
    expect(identical.metrics).toMatchObject({ correlation: null, norms: { rmse: 0 } });
    const singleConstant = compare(ramp, Array(8).fill(5));
    expect(singleConstant.metrics.correlation).toBeNull();
    expect(singleConstant.provenance.correlation.unavailableReason).toMatch(/constant over the finite pairs/);
    for (const first of [2, NaN]) {
      const insufficient = compare([first, ...Array(7).fill(NaN)], ramp);
      expect(insufficient.metrics.correlation).toBeNull();
      expect(insufficient.provenance.correlation.unavailableReason).toMatch(/at least two finite pairs/);
    }
  });

  it.each([1e308, Number.MIN_VALUE])("keeps the correlation finite at the representable scale %s", scale => {
    const a = [-1, 0, 1, 0, -1, 1, 0, 1].map(value => scale * value);
    expect(compare(a, a.map(value => -value)).metrics.correlation).toBeCloseTo(-1, 14);
  });
});

describe("Volume comparison coordinates", () => {
  const ramp: VolumeGrid = { dims: [2, 2, 2], origin: [0, 0, 0], spacing: [1, 1, 1],
    scalars: Float64Array.of(0, 1, 0, 1, 0, 1, 0, 1) };
  const input = (id: string, data: VolumeGrid, positionUnits: string, valueUnits = "K", coordinateSystem = "lab") => ({
    grid: data,
    volume: adaptDenseGridVolume({ id, label: id, sourceLabel: id, dataset: { kind: "volume", grid: data },
      grid: data, tracker: new Map(), positionUnits, valueUnits, coordinateSystem }),
  });

  it("matches the same physical grid across metric units and records both conversions", () => {
    const a = input("mm", { ...ramp, origin: [10, 20, 30], spacing: [-1, 2, 3] }, "mm");
    const b = input("m", { ...ramp, origin: [0.01, 0.02, 0.03], spacing: [-0.001, 0.002, 0.003] }, "m");
    const summary = compareVolumes({ a, b, alignment: "exact-grid", store: createVolumeTypedArrayStore() });
    expect(summary.metrics).toMatchObject({ finitePairCount: 8, missingPairCount: 0, norms: { rmse: 0 } });
    const coordinates = {
      coordinateSystem: "lab", targetPositionUnits: "mm", valueUnits: "K",
      volumeA: { positionUnits: "mm", scaleToTarget: 1 }, volumeB: { positionUnits: "m", scaleToTarget: 1000 },
    };
    expect(summary.provenance).toMatchObject({ coordinates, interpolation: "none", target: { origin: [10, 20, 30], spacing: [-1, 2, 3] } });
    expect(b.grid).toMatchObject({ origin: [0.01, 0.02, 0.03], spacing: [-0.001, 0.002, 0.003] });
    const exported = publishVolumeComparisonEvidence(a.volume, b.volume, {
      aKey: a.volume.identity.key, bKey: b.volume.identity.key, summary,
    });
    expect(JSON.parse(exported.reportJson!).comparison.provenance.coordinates).toEqual(coordinates);
    expect(exported.csv).toContain('"volumeBPositionScale","1000"');
    expect(exported.csv).toContain('"targetPositionUnits","mm"');
  });

  it("rejects equal numeric spacings in different units unless explicitly resampling", () => {
    const a = input("mm", ramp, "mm"), b = input("m", ramp, "m");
    const store = createVolumeTypedArrayStore();
    expect(() => compareVolumes({ a, b, alignment: "exact-grid", store })).toThrow(/incompatible/);
    expect(() => compareVolumes({ a, b, alignment: "reject-incompatible", store })).toThrow(/incompatible/);
    const result = compareVolumes({ a, b, alignment: "resample-b-to-a", store });
    expect(result.provenance).toMatchObject({ interpolation: "trilinear", coordinates: { targetPositionUnits: "mm" } });
    expect(result.metrics).toMatchObject({ finitePairCount: 8, missingPairCount: 0 });
    expect(result.metrics.norms.rmse).toBeCloseTo(0.999 / Math.SQRT2, 14);
    expect(store.get(result.fields.alignedB)).toEqual(Float64Array.of(0, 0.001, 0, 0.001, 0, 0.001, 0, 0.001));
  });

  it("uses the position units of the common target and keeps resampling domain checks", () => {
    const a = input("mm", ramp, "mm"), b = input("m", ramp, "m");
    const { scalars: _scalars, ...commonTarget } = b.grid;
    const result = compareVolumes({ a, b, alignment: "common-target-grid", commonTarget, store: createVolumeTypedArrayStore() });
    expect(result.provenance.coordinates).toMatchObject({ targetPositionUnits: "m", volumeA: { scaleToTarget: 0.001 } });
    expect(result.metrics).toMatchObject({ finitePairCount: 1, missingPairCount: 7, norms: { rmse: 0 } });
  });

  it("refuses incompatible declarations and unrepresentable coordinate conversions", () => {
    const a = input("mm", ramp, "mm");
    for (const [b, reason] of [
      [input("scanner", ramp, "mm", "K", "scanner"), /matching coordinate systems/],
      [input("celsius", ramp, "mm", "°C"), /matching scalar units/],
      [input("index", ramp, "index"), /cannot convert position units/],
      [input("far", { ...ramp, origin: [1e308, 0, 0] }, "m"), /outside numeric range/],
    ] as const) {
      expect(() => compareVolumes({ a, b, alignment: "resample-b-to-a", store: createVolumeTypedArrayStore() })).toThrow(reason);
    }
    const tinyA = input("tiny-m", { ...ramp, spacing: [1e-13, 1, 1] }, "m");
    const tinyB = input("tiny-nm", { ...ramp, spacing: [0.001, 1e9, 1e9] }, "nm");
    expect(() => compareVolumes({ a: tinyA, b: tinyB, alignment: "exact-grid", store: createVolumeTypedArrayStore() })).toThrow(/incompatible/);
  });
});
