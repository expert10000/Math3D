import { describe, expect, it } from "vitest";
import { DEFAULT_MESH_REFERENCE, meshReferenceFixture, verifyMeshNumerically } from "./meshReportVerification";
describe("Mesh analytic verification",()=>{
  it.each(["sphere","torus"] as const)("compares %s curvature to analytic references across projected refinements",kind=>{
    const mesh=meshReferenceFixture(kind),original=Array.from(mesh.positions);
    const result=verifyMeshNumerically(mesh,`source:${kind}`,{...DEFAULT_MESH_REFERENCE,kind});
    expect(result.fitMaximumError).toBeLessThan(1e-5);expect(result.levels).toHaveLength(3);
    expect(result.levels[0].K?.meanAbsoluteError).toBeGreaterThan(result.levels[2].K?.meanAbsoluteError??Infinity);
    expect(result.levels[0].H?.meanAbsoluteError).toBeGreaterThan(result.levels[2].H?.meanAbsoluteError??Infinity);
    expect(result.observedOrderK).toBeGreaterThan(0);expect(result.observedOrderH).toBeGreaterThan(0);
    expect(result.levels[0].valid).toBeGreaterThan(0);
    expect(result.levels[0].valid+result.levels[0].excluded).toBe(mesh.positions.length/3);
    if(kind==="sphere")expect(result.levels[0].excluded).toBe(30);
    expect(Array.from(mesh.positions)).toEqual(original);
  });
  it("rejects unrelated references and invalid settings without claiming accuracy",()=>{
    const result=verifyMeshNumerically(meshReferenceFixture("torus"),"torus",DEFAULT_MESH_REFERENCE);
    expect(result.status).toBe("reference mismatch");expect(result.levels).toEqual([]);
    expect(()=>verifyMeshNumerically(meshReferenceFixture("sphere"),"sphere",{...DEFAULT_MESH_REFERENCE,fitTolerance:-1})).toThrow();
  });
  it("distinguishes tolerance failures from reference fits",()=>{
    const result=verifyMeshNumerically(meshReferenceFixture("sphere"),"sphere",{...DEFAULT_MESH_REFERENCE,absoluteTolerance:0,relativeTolerance:0,refinements:0});
    expect(result.status).toBe("outside tolerance");expect(result.levels[0].K?.withinTolerance).toBe(false);
  });
  it("does not report curvature accuracy when no supported interior samples exist",()=>{
    const mesh={...meshReferenceFixture("sphere"),positions:Float32Array.from([0,0,0,1,0,0,0,1,0]),indices:Uint32Array.from([0,1,2])};
    const result=verifyMeshNumerically(mesh,"plane",{...DEFAULT_MESH_REFERENCE,kind:"plane",refinements:0});
    expect(result.status).toBe("unavailable");expect(result.levels[0].valid).toBe(0);expect(result.levels[0].K).toBeNull();
  });
});
