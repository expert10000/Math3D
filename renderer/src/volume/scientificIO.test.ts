import { describe,expect,it } from "vitest";
import { importedVolumeGrid, scientificVolumeDataset, scientificDatasetExport, scientificVolumeImportWorkingBytes, selectScientificVolumeComponent } from "./scientificIO";
import { adaptDenseGridVolume } from "./infrastructure";
import { computeVolumeStatistics } from "./analysis";
import { exportScientificVolume, importScientificVolume, probeScientificVolume, type ScientificVolumeMetadata } from "./scientificIO";
const metadata:ScientificVolumeMetadata={dimensions:[3,2,2],spacing:[.5,1.5,2],origin:[-1,2,4],direction:[0,-1,0,1,0,0,0,0,1],centering:"point",scalarType:"float32",components:1,coordinateSystem:"laboratory",positionUnits:"mm",valueUnits:"K",missingValuePolicy:"nan",missingValueSentinel:null,byteOrder:"little-endian"};
const values=Float32Array.from({length:12},(_,i)=>i-.25);
describe("scientific Volume I/O",()=>{
 it.each(["raw","npy","vti"] as const)("round-trips %s values and spatial metadata",format=>{const artifacts=exportScientificVolume("golden",format,values,metadata);const imported=importScientificVolume(artifacts);expect(Array.from(imported.values)).toEqual(Array.from(values));expect(imported.metadata).toMatchObject({dimensions:metadata.dimensions,spacing:metadata.spacing,origin:metadata.origin,direction:metadata.direction,scalarType:"float32",components:1,positionUnits:"mm",valueUnits:"K"});});
 it("probes metadata without materializing a second payload",()=>{const artifacts=exportScientificVolume("probe","npy",values,metadata);const probe=probeScientificVolume(artifacts);expect(probe).toMatchObject({format:"npy",expectedBytes:48});expect(probe.metadata.dimensions).toEqual([3,2,2]);});
 it("fails safely for malformed, truncated, endian-mismatched and oversized inputs",()=>{expect(()=>probeScientificVolume([{fileName:"bad.npy",bytes:new Uint8Array([1,2,3])}])).toThrow(/NPY/);const raw=exportScientificVolume("truncated","raw",values,metadata);expect(()=>importScientificVolume([{...raw[0],bytes:raw[0].bytes.slice(1)},raw[1]])).toThrow(/length/);const sidecar=JSON.parse(new TextDecoder().decode(raw[1].bytes));sidecar.byteOrder="big-endian";const imported=importScientificVolume([raw[0],{...raw[1],bytes:new TextEncoder().encode(JSON.stringify(sidecar))}]);expect(imported.values[0]).not.toBe(values[0]);expect(()=>probeScientificVolume(raw,{maximumBytes:16})).toThrow(/safety limit/);});
 it("rejects unsupported compression and honors cancellation",()=>{const compressed=new TextEncoder().encode('<?xml version="1.0"?><VTKFile compressor="vtkZLibDataCompressor"><ImageData/></VTKFile>');expect(()=>importScientificVolume([{fileName:"compressed.vti",bytes:compressed}])).toThrow(/Compressed/);expect(()=>importScientificVolume(exportScientificVolume("cancel","npy",values,metadata),{cancelled:()=>true})).toThrow(/cancelled/);});
 it("exports only explicit external artifacts and no local path",()=>{const artifact=exportScientificVolume("safe","npy",values,metadata);expect(JSON.stringify(artifact)).not.toMatch(/[A-Z]:\\|file:\/\//u);expect(artifact.every(item=>!item.fileName.includes("/"))).toBe(true);});
});


it("keeps component tuples, integer precision, sentinels and authoritative exports", () => {
  const meta = {...metadata, dimensions:[2,2,2] as [number,number,number], scalarType:"uint32" as const, components:2,
    missingValuePolicy:"sentinel" as const, missingValueSentinel:999};
  const values = new Uint32Array([16777217,10,999,20,3,30,4,40,5,50,6,60,7,70,8,80]);
  const imported = importScientificVolume(exportScientificVolume("tuples","npy",values,meta));
  const grid = importedVolumeGrid(imported);
  expect(grid.scalars).toBeInstanceOf(Float64Array);
  expect(grid.scalars).toHaveLength(8); expect(grid.scalars[0]).toBe(16777217); expect(grid.scalars[1]).toBeNaN();
  expect(Array.from(importedVolumeGrid(imported,1).scalars)).toEqual([10,20,30,40,50,60,70,80]);
  const dataset = scientificVolumeDataset(imported);
  const volume = adaptDenseGridVolume({id:"tuples",label:"Tuples",sourceLabel:"tuples",dataset,grid:dataset.grid,tracker:new Map(),missingValuePolicy:"nan"});
  expect(computeVolumeStatistics(grid.scalars).missingCount).toBe(1);
  const source = scientificDatasetExport(dataset,volume);
  const roundtrip = importScientificVolume(exportScientificVolume("again","npy",source.values,source.metadata));
  expect(roundtrip.values).toEqual(values); expect(roundtrip.metadata.scalarType).toBe("uint32");
  expect(roundtrip.metadata.components).toBe(2); expect(roundtrip.metadata.missingValueSentinel).toBe(999);
  expect(() => importedVolumeGrid(imported,2)).toThrow(/component/);
  const resampled = {...dataset, scientific:undefined};
  expect(scientificDatasetExport(resampled,volume).values).toBe(resampled.grid.scalars);
});


it("budgets the decoded source and scalar view before allocating either", () => {
  expect(scientificVolumeImportWorkingBytes({...metadata,dimensions:[128,128,128],scalarType:"uint8"})).toBe(128**3*6);
  expect(() => scientificVolumeImportWorkingBytes({...metadata,dimensions:[512,512,512],scalarType:"float64"})).toThrow(/working memory safety limit/);
});

describe("scientific component selection",()=>{
  const tuples=()=>{
    const samples=new Float64Array([2**40+.25,9,2**40+.5,999,2**40+.75,11,2**40+1,12]);
    const meta={...metadata,dimensions:[2,2,1] as [number,number,number],components:2,scalarType:"float64" as const,
      missingValuePolicy:"sentinel" as const,missingValueSentinel:999};
    return {samples,imported:importScientificVolume(exportScientificVolume("channels","npy",samples,meta))};
  };
  it("preserves Float64 tuples, spatial metadata and channel-specific missing values",()=>{
    const {samples,imported}=tuples(),first=scientificVolumeDataset(imported),second=selectScientificVolumeComponent(first,1);
    expect(first.grid.scalars[0]).toBe(2**40+.25);
    expect(Array.from(second.grid.scalars)).toEqual([9,NaN,11,12]);
    expect(second.grid.scalars).toBeInstanceOf(Float64Array);
    expect(second.grid).toMatchObject({dims:metadata.dimensions.map((_,i)=>[2,2,1][i]),origin:metadata.origin,spacing:metadata.spacing,direction:metadata.direction});
    expect(second.scientific?.sourceValues).toBe(first.scientific?.sourceValues);
    expect(second.scientific?.sourceValues).toEqual(samples);
    expect(computeVolumeStatistics(second.grid.scalars).missingCount).toBe(1);
    expect(selectScientificVolumeComponent(second,1)).toBe(second);
    expect(selectScientificVolumeComponent(second,0).grid.scalars).toEqual(first.grid.scalars);
    expect(scientificVolumeDataset(imported,1).grid.scalars).toEqual(second.grid.scalars);
    const volume=adaptDenseGridVolume({id:"channels",label:"Channels",sourceLabel:"channels",dataset:second,grid:second.grid,tracker:new Map()});
    const exported=scientificDatasetExport(second,volume);
    expect(importScientificVolume(exportScientificVolume("again","npy",exported.values,exported.metadata)).values).toEqual(samples);
  });
  it("changes definition identity even when component values are identical",()=>{
    const imported=importScientificVolume(exportScientificVolume("same","npy",new Float32Array(24).fill(3),{...metadata,components:2}));
    const first=scientificVolumeDataset(imported),second=selectScientificVolumeComponent(first,1),tracker=new Map();
    const adapt=(dataset:typeof first)=>adaptDenseGridVolume({id:"same",label:"Same",sourceLabel:"same",dataset,grid:dataset.grid,tracker});
    const a=adapt(first),b=adapt(second);
    expect(b.identity.volumeId).toBe(a.identity.volumeId);
    expect(b.identity.volumeRevision).toBe(a.identity.volumeRevision+1);
    expect(b.identity.definitionRevision).toBe(a.identity.definitionRevision+1);
    expect(b.source).toMatchObject({selectedComponent:1,sourceComponents:2});
    expect(b.provenance.definitionFingerprint).not.toBe(a.provenance.definitionFingerprint);
  });
  it("rejects invalid selection or unavailable source without changing the active dataset",()=>{
    const dataset=scientificVolumeDataset(tuples().imported),original=dataset.grid.scalars.slice();
    for(const selected of [-1,2,.5,NaN])expect(()=>selectScientificVolumeComponent(dataset,selected)).toThrow(/component/);
    expect(()=>selectScientificVolumeComponent({...dataset,scientific:{...dataset.scientific!,sourceValues:undefined}},1)).toThrow(/unavailable/);
    expect(()=>selectScientificVolumeComponent({...dataset,scientific:{...dataset.scientific!,sourceValues:new Float64Array(2)}},1)).toThrow(/layout/);
    expect(dataset.grid.scalars).toEqual(original);expect(dataset.scientific?.selectedComponent).toBe(0);
  });
});
