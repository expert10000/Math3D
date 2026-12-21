import { describe,expect,it } from "vitest";
import { closedMeshVolume,exampleBox,meshReferenceRequest,serializeMeshReferenceRequest,closedMeshBytes,sha256Checksum,compareMeshReference,nativeMeshConvergence,validateMeshReference,meshReferenceMethod,type MeshReferenceReceipt } from "@math3d/core";
const mesh=exampleBox(),report=closedMeshVolume(mesh,[0,0,1],16),request=meshReferenceRequest(mesh,report);
function fixture():MeshReferenceReceipt{return {method:meshReferenceMethod,provider:"sage",version:"TEST FIXTURE (not a live provider)",algorithm:"oriented-edge-integral/1",meshChecksum:request.meshChecksum,planId:request.planId,signedVolume:24,rows:request.samples.map(r=>({...r,area:6,perimeter:10}))};}
describe("closed mesh provider comparison",()=>{
  it("binds exact bytes, normalized frame and all sample boundaries",()=>{
    expect(request.meshChecksum).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(meshReferenceRequest(mesh,closedMeshVolume(mesh,[0,0,1],32)).planId).not.toBe(request.planId);
    expect(()=>meshReferenceRequest({...mesh,indices:mesh.indices.slice(3)},closedMeshVolume({...mesh,indices:mesh.indices.slice(3)},[0,0,1],16))).toThrow();
    const f=fixture();f.rows[0].distance+=.01;
    expect(()=>validateMeshReference(f,request)).toThrow("sample");
    expect(()=>validateMeshReference({...fixture(),planId:"foreign"},request)).toThrow();
    expect(()=>validateMeshReference({...fixture(),rows:fixture().rows.slice(1)},request)).toThrow();
  });
  it("checks mesh quantities independently and does not erase disagreement",()=>{
    const f=fixture(),ok=compareMeshReference(report,request,f);
    expect(ok.signedVolume.status).toBe("agreement");
    expect(ok.sliceVolume.reference).toBe(24);
    expect(ok.counts).toEqual({agreement:66,disagreement:0,missing:0});
    f.rows[0].area=7;
    const bad=compareMeshReference(report,request,f);
    expect(bad.rows[0].area.status).toBe("disagreement");
    expect(bad.rows[0].perimeter.status).toBe("agreement");
    expect(bad.sliceVolume.status).toBe("disagreement");
    f.rows[0].area=null;
    const missing=compareMeshReference(report,request,f);
    expect(missing.sliceVolume.status).toBe("missing");
    expect(missing.rows[15].cumulative.reference).toBeNull();
    expect(missing.rows[0].perimeter.status).toBe("agreement");
  });
  it("rejects malformed or negative perimeter and recomputes 16/32/64 slabs",()=>{
    const f=fixture();f.rows[0].perimeter=-1;expect(()=>validateMeshReference(f,request)).toThrow();
    const c=nativeMeshConvergence(mesh,[0,0,1]);expect(c.map(r=>r.slabs)).toEqual([16,32,64]);expect(c.every(r=>r.sliceVolume===24&&r.difference===0)).toBe(true);
    expect(()=>nativeMeshConvergence(mesh,[0,0,1],AbortSignal.abort())).toThrow();
  });
});

it("keeps negative zero in exported coordinates for independent checksum verification",()=>{const m=exampleBox();m.positions[0]=-0;const r=meshReferenceRequest(m,closedMeshVolume(m,[0,0,1],16));const reopened=JSON.parse(serializeMeshReferenceRequest(r));expect(Object.is(reopened.mesh.positions[0],-0)).toBe(true);expect(sha256Checksum(closedMeshBytes(reopened.mesh))).toBe(r.meshChecksum);});
