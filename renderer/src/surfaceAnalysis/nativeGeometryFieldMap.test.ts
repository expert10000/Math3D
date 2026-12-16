import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {createAtlasReference,createAtlasSurfaceDocument} from "@math3d/core";
import {runNativeGeometryStudy} from "./nativeGeometryStudy";
import {nativeGeometryFieldMap,nativeGeometryFieldColor} from "./nativeGeometryFieldMap";

describe("MK-D09 source-bound curvature field maps",()=>{
  it("maps samples by original UV, retains native boundary values, masks unqualified discrete data",()=>{
    const study=runNativeGeometryStudy(createAtlasSurfaceDocument(createAtlasReference("torus")),{levels:[9]});
    const k=nativeGeometryFieldMap(study,9,"nativeK")!,e=nativeGeometryFieldMap(study,9,"errorK")!;
    assert.equal(k.cells.length,81);assert.equal(k.qualified,81);assert.equal(e.qualified,49);
    assert.ok(k.minimum!<0&&k.maximum!>0);assert.equal(e.cells[0]!.value,null);assert.notEqual(k.cells[0]!.value,null);
    assert.deepEqual(k.cells[23]!.parameter,study.report.levels[0]!.cells[23]!.parameter);
    assert.equal(k.cells[23]!.row,2);assert.equal(k.cells[23]!.column,5);
    assert.equal(k.absoluteScale,Math.max(Math.abs(k.minimum!),Math.abs(k.maximum!)));
    assert.equal(nativeGeometryFieldMap(study,17,"nativeK"),null);
    assert.equal(nativeGeometryFieldMap({...study,reportHash:"altered"},9,"nativeK"),null);
  });
  it("renders signed extrema, bounded values, zero and unavailable distinctly",()=>{
    assert.equal(nativeGeometryFieldColor(-1,1),"rgb(29,78,216)");
    assert.equal(nativeGeometryFieldColor(1,1),"rgb(185,28,28)");
    assert.equal(nativeGeometryFieldColor(0,0),"rgb(241,245,249)");
    assert.equal(nativeGeometryFieldColor(2,1),nativeGeometryFieldColor(1,1));
    assert.notEqual(nativeGeometryFieldColor(null,1),nativeGeometryFieldColor(0,1));
  });
});
