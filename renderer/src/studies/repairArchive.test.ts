import {expect,test} from "vitest";
import type {SurfaceMeshData} from "../mesh/surfaceMesh";
import {meshFingerprint} from "./meshHandoff";
import {captureComparisonMesh} from "./comparisonCheckpoint";
import {readRepairArchiveRef,recoverRepairArchive,repairArchiveBytes} from "./repairArchive";
import {sha256Checksum} from "@math3d/core";

test("the portable historical sidecar round trips geometry beyond the inline Project limit",()=>{
  const faces=96_000;
  const p=new Float32Array(faces*9);
  for(let i=0;i<faces;i++)p.set([i,0,0,i+1,0,0,i,1,0],9*i);
  const mesh:SurfaceMeshData={positions:p,indices:null,label:"Historical",source:{kind:"detachedMesh"}};
  expect(()=>captureComparisonMesh(mesh)).toThrow("per-snapshot");
  const raw=repairArchiveBytes(mesh), fingerprint=meshFingerprint(mesh);
  const ref=readRepairArchiveRef({version:1,checksum:sha256Checksum(raw),byteLength:raw.length});
  const restored=recoverRepairArchive(raw,fingerprint,faces-1,ref);
  expect(restored.positions.slice(-9)).toEqual(mesh.positions.slice(-9));
  expect(()=>recoverRepairArchive(raw,fingerprint,faces,ref)).toThrow("correspondence");
  raw[raw.length-1]^=1;
  expect(()=>recoverRepairArchive(raw,fingerprint,0,ref)).toThrow("checksum");
});
