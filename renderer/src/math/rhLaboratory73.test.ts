import { expect, it } from "vitest";
import {
  defaultRHStudy, createRHManifest, readRHManifest, rhAdaptiveIntegral, rhArithmeticTable, rhCatalogueCount,
  rhCircleContour, rhDomainGrid, rhExplicitPsi, rhLogarithmicIntegral, rhMidpointDeviation, rhRectangleContour,
} from "@math3d/core";
import { rhComparePrecisionReceipts } from "../studies/rhPrecisionProjection";
import { archiveRHExperiment, compareRHProfiles, readRHExperiment } from "../studies/rhExperimentArchive";
import type { RHPrecisionGrid } from "@math3d/core";

it("checks arithmetic functions against elementary identities and independent mpmath li values", () => {
  const rows = rhArithmeticTable(100);
  expect(rows.slice(0,10).map(row=>row.mu)).toEqual([1,-1,-1,0,-1,1,-1,0,0,1]);
  expect(rows[9].mertens).toBe(-1);
  expect(rows[7].mangoldt).toBe(Math.log(2));
  expect(rows[5].mangoldt).toBe(0);
  expect(rows[99].pi).toBe(25);
  expect(rows[7].theta).toBeCloseTo(Math.log(2*3*5*7),14);
  expect(rows[7].psi).toBeCloseTo(3*Math.log(2)+Math.log(3*5*7),14);
  expect(rhLogarithmicIntegral(2)).toBeCloseTo(1.0451637801174928,14);
  expect(rhLogarithmicIntegral(100)).toBeCloseTo(30.12614158407963,12);
  expect(rhLogarithmicIntegral(1)).toBeNull();
});

it("identifies contour convergence and withholds results when the budget or a pole prevents an estimate", () => {
  const circle = rhCircleContour("1/z",{re:0,im:0},1);
  const estimate = rhAdaptiveIntegral(circle,1e-4);
  expect(estimate.status).toBe("approximate");
  expect(estimate.value?.im).toBeCloseTo(2*Math.PI,4);
  expect(estimate.value?.re).toBeCloseTo(0,11);
  expect(rhAdaptiveIntegral(circle,1e-8,20)).toMatchObject({status:"budget",value:null});
  const crossing = rhRectangleContour("1/z",{re:0,im:0},{re:1,im:1});
  expect(rhAdaptiveIntegral(crossing,1e-4)).toMatchObject({status:"unresolved",value:null});
});

it("checks Cesàro normalization and catalogue coverage boundaries", () => {
  const plain = [0,1,2,3].map(n=>rhExplicitPsi(8,n)!.approximation);
  expect(rhExplicitPsi(8,3,true)!.approximation).toBeCloseTo(plain.reduce((a,b)=>a+b)/4,13);
  expect(rhCatalogueCount(13)?.complete).toBe(0);
  expect(rhCatalogueCount(15)?.complete).toBe(1);
  expect(rhCatalogueCount(100)?.complete).toBe(6);
});

it("bounds two-pass refinement and keeps new display settings out of the numerical revision", () => {
  const region = { minRe:-1,maxRe:2,minIm:-1,maxIm:1,size:33 };
  const grid = rhDomainGrid("z",region,300,undefined,true,.5,2);
  expect(grid.refined!.length).toBeGreaterThan(new Set(grid.refined!.map(cell=>cell.index)).size);
  expect(grid.refined!.length).toBeLessThanOrEqual(512);
  for (const cell of grid.refined!) expect(rhMidpointDeviation(grid,cell)).toBeLessThan(1e-12);
  const initial = defaultRHStudy("RH-S09");
  const clipped = createRHManifest({...initial,field:{...initial.field!,clipHeight:2}});
  expect(clipped.studyRevision).toBe(createRHManifest(initial).studyRevision);
  expect(readRHManifest(clipped)?.state.field?.clipHeight).toBe(2);
});

it("retains a decimal difference that vanishes in binary64 and rejects different exact lattices", () => {
  const receipt:RHPrecisionGrid = {format:"math3d.rh-precision-grid",version:1,provider:"mpmath 1.3.0",evidence:"numerical",
    size:2,digits:50,bounds:["1/2","2","3","4"],cells:["4","3"].flatMap(t=>["1/2","2"].map(sigma=>
      ({sigma,t,status:"ok",re:"1.00000000000000000000000000001",im:"-1e-405"})))};
  const revised = {...receipt,cells:receipt.cells.map(cell=>({...cell,re:"1.00000000000000000000000000002",im:"-2e-405"}))};
  expect(rhComparePrecisionReceipts(receipt,revised)?.[0]).toEqual({real:"1e-29",imaginary:"-1e-405",magnitude:1e-29});
  expect(rhComparePrecisionReceipts(receipt,{...revised,cells:revised.cells.map(cell=>({...cell,t:"5"}))})).toBeNull();
});

it("reopens reproducible observations and compares only common station and method series", () => {
  const manifest=createRHManifest(defaultRHStudy("RH-S14"));
  const profile={axis:"n",unit:"count",x:[1,2],series:[{label:"π",color:"#005f73",values:[0,1]}]};
  const archive = archiveRHExperiment(manifest,profile,"Finite table",1);
  expect(readRHExperiment(JSON.parse(JSON.stringify(archive)))).toEqual(archive);
  expect(readRHExperiment({...archive,evidence:"certified"})).toBeNull();
  expect(compareRHProfiles(profile,{...profile,x:[1,3]})).toBeNull();
  expect(compareRHProfiles(profile,profile)?.series[0].values).toEqual([0,0]);
});
