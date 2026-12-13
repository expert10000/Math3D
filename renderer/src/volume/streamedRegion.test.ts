import { describe,expect,it,vi } from "vitest";
import { streamedMatchRegion,streamedRegionDataset,streamedThresholdRegionMeasures,validStreamTileRanking,VolumeRegionLoader } from "./streamedRegion";
import type { VolumeStreamApi,VolumeStreamMetadata,VolumeStreamRegion,VolumeStreamRequest,VolumeStreamResponse,
  VolumeStreamSource,VolumeStreamThresholdRegion,VolumeStreamTileRanking } from "../../../src/shared/volumeStreaming";
import { adaptDenseGridVolume } from "./infrastructure";
import { scientificDatasetExport } from "./scientificIO";
const source:VolumeStreamSource={id:"capability",versionToken:"generation",fileName:"huge.raw",format:"raw",byteLength:8*1024**3,maxScanThresholds:16,metadata:{
  dimensions:[1024,1024,1024],origin:[2,3,4],spacing:[.5,-2,3],direction:[0,-1,0,1,0,0,0,0,1],components:2,scalarType:"float64",centering:"cell",
  coordinateSystem:"lab",positionUnits:"mm",valueUnits:"K",byteOrder:"little-endian",missingValuePolicy:"nan",missingValueSentinel:null},
  tileRanking:{edge:64,tileCount:4096,maxTiles:65_536,maxResults:8}};
const request=(requestId="one"):VolumeStreamRequest=>({sourceId:source.id,requestId,origin:[10,20,30],size:[2,3,4],component:1});
const region=(req=request()):VolumeStreamRegion=>({...req,values:Float64Array.from({length:24},(_,i)=>2**40+i*.25),bytesRead:384,maxReadBytes:32,sourceBytes:source.byteLength});

describe("whole-file threshold region measures", () => {
  const metadata:VolumeStreamMetadata={...source.metadata,spacing:[-1,2,3],direction:[2,1,0,0,1,0,0,0,1]};
  const scratch={neighborBytesRead:0,scratchBytes:0};

  it("uses the signed and sheared basis and preserves area when a neighbor goes missing", () => {
    const first=streamedThresholdRegionMeasures(metadata,{...scratch,
      faceCounts:{known:[2,4,4],missing:[0,0,0],exterior:[0,0,0]}},2);
    const reclassified=streamedThresholdRegionMeasures(metadata,{...scratch,
      faceCounts:{known:[2,3,4],missing:[0,1,0],exterior:[0,0,0]}},2);
    expect(first).toMatchObject({physicalVolume:24,missingArea:0,exteriorArea:0});
    expect(first?.knownArea).toBeCloseTo(40+12*Math.sqrt(2),12);
    expect(reclassified).toMatchObject({physicalVolume:24,missingArea:6,exteriorArea:0});
    expect(reclassified?.knownArea).toBeCloseTo(34+12*Math.sqrt(2),12);
    expect(reclassified?.totalArea).toBeCloseTo(first!.totalArea,12);
  });

  it("uses only exterior faces for a one-cell reflected file and checks the result before publishing", () => {
    const packet:VolumeStreamThresholdRegion={...scratch,faceCounts:{known:[0,0,0],missing:[0,0,0],exterior:[2,2,2]}};
    const reflected:VolumeStreamMetadata={...source.metadata,spacing:[-1,2,3]};
    expect(streamedThresholdRegionMeasures(reflected,packet,1))
      .toEqual({physicalVolume:6,knownArea:0,missingArea:0,exteriorArea:22,totalArea:22});
    expect(streamedThresholdRegionMeasures(reflected,packet,0)).toBeNull();
    expect(streamedThresholdRegionMeasures({...metadata,centering:"point"},packet,1)).toBeNull();
    expect(streamedThresholdRegionMeasures({...metadata,direction:[1,0,0,1,0,0,0,0,1]},packet,1)).toBeNull();
    expect(streamedThresholdRegionMeasures({...metadata,spacing:[Number.MAX_VALUE,2,3]},packet,1)).toBeNull();
  });
});

it("qualifies ranked region replies with clipped edges, exact counts and stable ordering", () => {
  const rankedSource: VolumeStreamSource = {
    ...source, metadata: { ...source.metadata, dimensions: [260,130,66] },
    tileRanking: { ...source.tileRanking, tileCount:30 },
  };
  const ranking: VolumeStreamTileRanking = {
    matchingTileCount: 2, counterBytes: 120,
    tiles: [
      { origin:[192,64,0], size:[64,64,64], aboveCount:5 },
      { origin:[256,128,64], size:[4,2,2], aboveCount:5 },
    ],
  };
  expect(validStreamTileRanking(rankedSource,ranking,10)).toBe(true);
  expect(validStreamTileRanking(rankedSource,ranking,11)).toBe(false);
  expect(validStreamTileRanking(rankedSource,{...ranking,counterBytes:121},10)).toBe(false);
  expect(validStreamTileRanking(rankedSource,{...ranking,tiles:[...ranking.tiles].reverse()},10)).toBe(false);
  expect(validStreamTileRanking(rankedSource,{...ranking,tiles:[ranking.tiles[0], {...ranking.tiles[1],size:[64,64,64]}]},10)).toBe(false);
});

describe("streamed match region", () => {
  it("adds context around the full match bounds", () => {
    expect(streamedMatchRegion([256,128,128], { min:[190,70,110], max:[194,73,112], first:[190,70,110] }))
      .toEqual({ origin:[188,68,108], size:[9,8,7], partial:false });
  });

  it("clamps context at file edges and keeps every hit when the bounds exactly fit", () => {
    expect(streamedMatchRegion([256,2,128], { min:[128,1,127], max:[255,1,127], first:[255,1,127] }))
      .toEqual({ origin:[128,0,123], size:[128,2,5], partial:false });
  });

  it("anchors an oversized view at the first actual hit, even when the bounds start elsewhere", () => {
    expect(streamedMatchRegion([256,48,128], { min:[2,4,4], max:[250,45,127], first:[246,45,4] }))
      .toEqual({ origin:[192,0,0], size:[64,48,64], partial:true });
  });

  it("withholds bounds that place the first match outside the box or source", () => {
    expect(streamedMatchRegion([4,4,4], { min:[0,0,0], max:[2,2,2], first:[0,0,3] })).toBeNull();
    expect(streamedMatchRegion([4,4,4], { min:[0,0,0], max:[4,2,2], first:[0,0,0] })).toBeNull();
  });
});

describe("resident regions of file-backed Volumes",()=>{
  it("retains precision, signed/rotated placement, component and explicit region-only provenance",()=>{
    const data=region(),dataset=streamedRegionDataset(source,data);
    expect(dataset.grid.origin).toEqual([42,8,94]);expect(dataset.grid.dims).toEqual([2,3,4]);expect(dataset.grid.centering).toBe("cell");
    expect(dataset.grid.scalars).toBe(data.values);expect(dataset.grid.scalars[1]).toBe(2**40+.25);expect(dataset.scientific).toBeUndefined();
    const volume=adaptDenseGridVolume({id:dataset.sourceId!,label:dataset.label!,dataset,grid:dataset.grid,sourceLabel:dataset.label!,tracker:new Map(),
      positionUnits:"mm",valueUnits:"K",coordinateSystem:"lab",missingValuePolicy:"nan"});
    expect(volume.source).toMatchObject({selectedComponent:1,sourceComponents:2,streamedRegion:{dimensions:[1024,1024,1024],origin:[10,20,30],size:[2,3,4]}});
    expect(volume.storage.byteLength).toBe(192);expect(volume.spatial.dimensions).toEqual([2,3,4]);
    const exported=scientificDatasetExport(dataset,volume);expect(exported.values).toBe(data.values);
    expect(exported.metadata).toMatchObject({dimensions:[2,3,4],components:1,scalarType:"float64",origin:[42,8,94],positionUnits:"mm",valueUnits:"K"});
    expect(streamedRegionDataset({...source,id:"reopened"},region({...request(),sourceId:"reopened"})).sourceId).toBe(dataset.sourceId);
  });
  it("rejects wrong-source, truncated and out-of-bounds replies",()=>{
    for(const bad of [{...region(),sourceId:"other"},{...region(),values:new Float64Array(1)},{...region(),origin:[1024,0,0] as [number,number,number]}])
      expect(()=>streamedRegionDataset(source,bad)).toThrow(/does not match/);
  });
  it("refuses overflowing physical placement before publishing a viewer dataset",()=>{
    expect(()=>streamedRegionDataset({...source,metadata:{...source.metadata,spacing:[Number.MAX_VALUE,2,3]}},region())).toThrow(/physical coordinates/);
    const data=region({...request(),origin:[0,0,0]});
    expect(()=>streamedRegionDataset({...source,metadata:{...source.metadata,origin:[0,0,0],direction:[1,0,0,0,1,0,0,0,1],spacing:[Number.MAX_VALUE,2,3]}},data)).toThrow(/physical coordinates/);
  });
});

function controlled(){
  const pending:{request:VolumeStreamRequest;resolve:(response:VolumeStreamResponse<VolumeStreamRegion>)=>void}[]=[];
  const api:Pick<VolumeStreamApi,"read"|"cancel">={read:req=>new Promise(resolve=>{pending.push({request:req,resolve});}),cancel:vi.fn(async()=>{})};
  return {api,pending,loader:new VolumeRegionLoader(api)};
}
describe("streamed region request lifecycle",()=>{
  it("serializes superseding reads and withholds the first late success",async()=>{
    const {loader,pending,api}=controlled(),first=loader.load(request());await Promise.resolve();await Promise.resolve();
    const second=loader.load(request("two"));expect(api.cancel).toHaveBeenCalledWith(source.id,"one");expect(pending).toHaveLength(1);
    pending[0].resolve({ok:true,value:region(pending[0].request)});expect(await first).toMatchObject({ok:false,cancelled:true});
    await Promise.resolve();await Promise.resolve();expect(pending).toHaveLength(2);
    pending[1].resolve({ok:true,value:region(pending[1].request)});expect(await second).toMatchObject({ok:true});loader.dispose();
  });
  it("cancels a queued read before invoking the native API",async()=>{
    const {loader,pending}=controlled(),result=loader.load(request());loader.cancel();
    expect(await result).toMatchObject({ok:false,cancelled:true});expect(pending).toHaveLength(0);loader.dispose();
  });
  it("withholds completion on disposal and refuses further loads",async()=>{
    const {loader,pending}=controlled(),result=loader.load(request());await Promise.resolve();await Promise.resolve();loader.dispose();
    pending[0].resolve({ok:true,value:region()});expect(await result).toMatchObject({ok:false,cancelled:true});
    expect(await loader.load(request())).toMatchObject({ok:false,cancelled:true});
  });
  it("rejects mismatched echoes and handles native failures without poisoning retry",async()=>{
    let count=0;const loader=new VolumeRegionLoader({cancel:async()=>{},read:async req=>{
      if(++count===1)throw new Error("read failed");return {ok:true,value:region({...req,component:0})};
    }});
    expect(await loader.load(request())).toMatchObject({ok:false,error:"read failed"});
    expect(await loader.load(request())).toMatchObject({ok:false,error:expect.stringMatching(/does not match/)});loader.dispose();
  });
});
