import {describe,it,expect} from "vitest";
import {ARCHITECTURE_PROJECTION} from "@math3d/core";
import {buildArchitectureBackendMatrix,architectureMatrixBackendProvider,MATRIX_RECEIPT_TTL_MS,
  type MatrixFilter,type MatrixDiscoveryReceipt} from "./architectureBackendMatrixModel";
import type {ScientificBackendCapabilitySnapshot} from "@math3d/kernel";
const filter:MatrixFilter={environment:"all",module:"all",method:"all",query:""};
const now=100000;
const operation=(operationType:string)=>({operationType,retrySafety:"never" as const,maxInputBytes:16,maxOutputBytes:32,maxMemoryBytes:64,maxWorkUnits:128});
const backend=(backendId:string,availability:"available"|"unavailable",ops:string[]):ScientificBackendCapabilitySnapshot=>({
  schemaVersion:1,backendId,backendVersion:"test",transport:"worker",priority:1,supportsCancellation:false,availability,operations:ops.map(operation)
});
const receipt=(backends:ScientificBackendCapabilitySnapshot[]):MatrixDiscoveryReceipt=>({checkedAt:now,environment:"browser",backends,failures:[]});
const find=(id:string)=>ARCHITECTURE_PROJECTION.entries.find(e=>e.id===id)!;
describe("MK-ARCH-07 backend comparison",()=>{
  it("keeps all readiness unknown without a receipt; CGAL, VTK and Wolfram are distinct",()=>{
    const row=buildArchitectureBackendMatrix(filter,null,now,[find("native.surface.laplace-beltrami")])[0]!;
    expect(row.cells.map(c=>c.provider)).toEqual(["native","sage","wolfram","python","cgal","vtk"]);
    expect(row.cells[0]?.declaration).toBe("local-source");
    expect(row.cells.every(c=>c.observation==="unknown")).toBe(true);
    expect(architectureMatrixBackendProvider("sage-impostor")).toBeUndefined();
  });
  it("does not mistake runtime availability for an advertised operation",()=>{
    const entry=ARCHITECTURE_PROJECTION.entries.find(e=>e.origin==="scientific-registry"&&e.operations.some(o=>o.id==="curve.analyze"))!;
    const make=(r:MatrixDiscoveryReceipt|null,t=now,f=filter)=>buildArchitectureBackendMatrix(f,r,t,[entry])[0]!.cells[0]!;
    expect(make(receipt([backend("curve-worker","available",["curve.analyze"])]))).toMatchObject({observation:"advertised",advertisedOperationIds:["curve.analyze"]});
    expect(make(receipt([backend("curve-worker","available",[])]))).toMatchObject({observation:"not-advertised"});
    expect(make(receipt([backend("curve-worker","unavailable",[])]))).toMatchObject({observation:"observed-unavailable"});
    expect(make(receipt([backend("unknown-worker","available",["curve.analyze"])]))).toMatchObject({observation:"unknown"});
    expect(make(receipt([backend("curve-worker","available",["curve.analyze"])]),now+MATRIX_RECEIPT_TTL_MS+1)).toMatchObject({observation:"stale",advertisedOperationIds:[]});
    expect(make(receipt([backend("curve-worker","available",["curve.analyze"])]),now,{...filter,environment:"desktop"})).toMatchObject({observation:"other-platform"});
    expect(make({...receipt([backend("curve-worker","unavailable",[])]),failures:[{name:"fixture",reason:"probe-failed"}]})).toMatchObject({observation:"unknown"});
  });
  it("filters methods/domains and separates outside-platform declaration from source-only entries",()=>{
    const gaussian=find("surface.curvature.gaussian");
    const rows=buildArchitectureBackendMatrix({...filter,module:"surface",environment:"mobile",method:"numerical"},null,now,[gaussian]);
    expect(rows[0]?.cells[0]?.declaration).toBe("outside-platform");
    expect(buildArchitectureBackendMatrix({...filter,query:"laplace",method:"source"},null,now).map(r=>r.capability.id)).toContain("native.surface.laplace-beltrami");
    expect(buildArchitectureBackendMatrix({...filter,module:"number-theory"},null,now,[gaussian])).toEqual([]);
  });
});
