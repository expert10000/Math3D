import {describe,it,expect} from "vitest";
import {DEFAULT_EVIDENCE_LAYER,type GeometryEvidenceField} from "./evidenceLayers";
import {evidenceRange,renderGeometryEvidence} from "./evidenceLayerRendering";
import {DEFAULT_SURFACE_COLOR,surfaceColorKey} from "./surfaceColorTypes";
const field=(values:(number|null)[]):GeometryEvidenceField=>({sourceId:"fixture",sourceRevision:0,fingerprint:"fixture",method:"fixture",basis:"fixture",
  positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2],K:values,H:values,k1:values,k2:values,
  normals:[0,0,1,0,0,1,0,0,1],d1:Array(9).fill(0),d2:Array(9).fill(0),directionValid:[0,0,0],quality:["valid","valid","valid"],warnings:[0,0,0],
  coverage:{valid:3,uncertain:0,boundary:0,sharp:0,unsupported:0},notes:[]});
describe("Geometry evidence colour normalization",()=>{
  it.each([1e-300,1e300,1.7e308])("keeps the same signed palette after scaling by %s",scale=>{
    const expected=renderGeometryEvidence(field([-1,0,1]),DEFAULT_EVIDENCE_LAYER).mesh.colors!;
    const actual=renderGeometryEvidence(field([-scale,0,scale]),DEFAULT_EVIDENCE_LAYER).mesh.colors!;
    actual.forEach((v,i)=>{expect(Number.isFinite(v)).toBe(true);expect(v).toBeCloseTo(expected[i],12);});
  });
  it.each([Number.MAX_VALUE,-Number.MAX_VALUE,1e308])("builds a finite nonempty range for constant %s",value=>{
    const settings={...DEFAULT_EVIDENCE_LAYER,rangeMode:"auto" as const},source=field([value,value,value]);
    const range=evidenceRange(source,settings);expect(Number.isFinite(range.min)).toBe(true);expect(Number.isFinite(range.max)).toBe(true);expect(range.min).toBeLessThan(range.max);
    expect(renderGeometryEvidence(source,settings).mesh.colors!.every(Number.isFinite)).toBe(true);
  });
  it("reserves white for the actual zero level even on tiny scalar fields",()=>{
    const source=field([-1e-300,0,1e-300]);source.coloring={version:1,key:surfaceColorKey(DEFAULT_SURFACE_COLOR),config:DEFAULT_SURFACE_COLOR,
      label:"fixture",unit:"field value",method:"fixture",notes:[],values:source.K,rgb:null,
      contours:[-1e-301,0,1e-301].map(level=>({level,points:[[0,0,0],[1,0,0]]})),path:[],pathLength:null,chordLength:null,markers:[],reference:null};
    const rendering=renderGeometryEvidence(source,{...DEFAULT_EVIDENCE_LAYER,quantity:"color"});
    expect(rendering.lines.find(group=>group.color===0xffffff)!.lines).toHaveLength(1);
  });
});
