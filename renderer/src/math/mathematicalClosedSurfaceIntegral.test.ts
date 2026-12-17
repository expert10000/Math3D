import {describe,it} from "vitest";
import assert from "node:assert/strict";
import {createAtlasReference,createAtlasSurfaceDocument,integrateMathematicalClosedSurface,mathematicalAtlasReferenceCurvature} from "@math3d/core";

describe("MK-D10 smooth closed-surface integral reference fixtures",()=>{
  it("integrates K dA and area on a sphere with convergent midpoint estimates, without sampling poles",()=>{
    const source=createAtlasSurfaceDocument(createAtlasReference("sphere",{R:2}));
    const r=integrateMathematicalClosedSurface(source);
    assert.equal(r.status,"completed",r.reason);assert.equal(r.reference?.eulerCharacteristic,2);
    assert.equal(r.reference?.gaussianIntegral,4*Math.PI);
    assert.equal(r.levels.length,3);assert.equal(r.evaluations,8**2+16**2+32**2);
    const coarse=r.levels[0]!,fine=r.levels[2]!;
    assert.ok(Math.abs(fine.gaussBonnetResidual)<Math.abs(coarse.gaussBonnetResidual));
    assert.ok(Math.abs(fine.gaussBonnetResidual)<=r.absoluteGaussBonnetTolerance);
    assert.ok(fine.areaRelativeError<=r.relativeAreaTolerance);
    assert.equal(mathematicalAtlasReferenceCurvature(createAtlasReference("sphere"),[0,Math.PI/2]),null);
  });
  it("integrates positive and negative K over a complete ring torus against exact area and zero total curvature",()=>{
    const r=integrateMathematicalClosedSurface(createAtlasSurfaceDocument(createAtlasReference("torus",{R:3,r:1})));
    assert.equal(r.status,"completed",r.reason);assert.equal(r.reference?.area,12*Math.PI**2);
    for(const level of r.levels){assert.ok(Math.abs(level.gaussBonnetResidual)<1e-10);assert.ok(level.areaRelativeError<1e-10);}
  });
  it("withholds open surfaces and respects aggregate budget and cancellation",()=>{
    assert.equal(integrateMathematicalClosedSurface(createAtlasSurfaceDocument(createAtlasReference("plane"))).status,"unsupported");
    const sphere=createAtlasSurfaceDocument(createAtlasReference("sphere"));
    assert.equal(integrateMathematicalClosedSurface(sphere,{maxEvaluations:1}).status,"limit");
    assert.equal(integrateMathematicalClosedSurface(sphere,{}, {shouldCancel:()=>true}).status,"cancelled");
  });
});
