import { describe, expect, it } from "vitest";
import type { VolumeStreamScan, VolumeStreamSource } from "../../../src/shared/volumeStreaming";
import { countStreamedTileAbove, readSavedStreamRanking, writeSavedStreamRanking } from "./savedStreamRanking";

const source: VolumeStreamSource = {
  id:"native-capability", fileName:"survey.raw", format:"raw", versionToken:"original-generation",
  byteLength:1040, maxScanThresholds:16, tileRanking:{edge:64,tileCount:2,maxTiles:65_536,maxResults:8},
  metadata:{
    dimensions:[65,1,1],components:2,scalarType:"float64",valueUnits:"K",
    origin:[10,20,30],spacing:[1,1,1],direction:[1,0,0,0,1,0,0,0,1],
    coordinateSystem:"lab",positionUnits:"mm",centering:"point",byteOrder:"little-endian",
    missingValuePolicy:"sentinel",missingValueSentinel:999,
  },
};
const scan: VolumeStreamScan = {
  sourceId:source.id, requestId:"live-request", component:1, versionToken:source.versionToken,
  finiteCount:65, missingCount:0, minimum:0, maximum:12, bytesRead:1040, maxReadBytes:1040,
  counts:[{threshold:10,belowCount:62,equalCount:0,aboveCount:3}],
  tileRanking:{matchingTileCount:2,counterBytes:8,tiles:[
    {origin:[0,0,0],size:[64,1,1],aboveCount:2},{origin:[64,0,0],size:[1,1,1],aboveCount:1},
  ]},
};
const text = writeSavedStreamRanking(source, scan);
const record = readSavedStreamRanking(text, source);
const [fullTile, edgeTile] = record.ranking.tiles;

describe("saved streamed Volume rankings", () => {
  it("preserves results and source metadata across a new capability", () => {
    const reopened = readSavedStreamRanking(text, {...source,id:"new-session"});
    expect(reopened).toMatchObject({
      format:"math3d.volume-hotspot-ranking",version:1,component:1,threshold:10,aboveCount:3,
      source:{fileName:"survey.raw",versionToken:source.versionToken,dimensions:[65,1,1],valueUnits:"K"},
      ranking:scan.tileRanking,
    });
    expect(text).not.toContain(source.id);
    expect(text).not.toContain(scan.requestId);
  });

  it("requires the same file generation and tile layout", () => {
    expect(() => readSavedStreamRanking(text, {...source,versionToken:"changed"})).toThrow(/different file generation/);
    expect(() => readSavedStreamRanking(text, {...source,metadata:{...source.metadata,dimensions:[64,1,1]}}))
      .toThrow(/different file generation/);
    expect(() => writeSavedStreamRanking({...source,id:"other"},scan)).toThrow(/open source/);
  });

  it.each([
    { component:2 },
    { threshold:"10" },
    { ranking:{...record.ranking,tiles:[fullTile,{...edgeTile,size:[2,1,1]}]} },
    { ranking:{...record.ranking,tiles:[fullTile,null]} },
    { aboveCount:4 },
  ])("rejects malformed or inconsistent payloads", patch => {
    expect(() => readSavedStreamRanking(JSON.stringify({...record,...patch}),source)).toThrow(/invalid counts or tile bounds/);
  });

  it("counts only finite live samples strictly above the stored threshold", () => {
    const values = Float64Array.of(-1e-200,1e-200,0,NaN,Infinity,-Infinity);
    expect(countStreamedTileAbove(values,0)).toBe(1);
    expect(countStreamedTileAbove(values,1e-200)).toBe(0);
  });
});
