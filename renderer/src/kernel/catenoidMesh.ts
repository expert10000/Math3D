import {encodeMeshBuffers,sha256Checksum,structuralHash} from "@math3d/core";
import {catenoidReference} from "../mesh/meshCurvatureNumericalReference";
import {validateCatenoid,type CatenoidStudy} from "./catenoidStudy";

export function bindCatenoidMesh(study:CatenoidStudy){
  validateCatenoid(study);
  const {azimuth,axial,lower,upper}=study;
  const {mesh}=catenoidReference(azimuth,axial,study);
  const bytes=encodeMeshBuffers(mesh);
  const vertices=Array.from({length:azimuth*(axial+1)},(_,index)=>{
    const ring=Math.floor(index/azimuth),column=index%azimuth;
    return {index,ring,column,u:2*Math.PI*column/azimuth,v:ring===axial?upper:lower+(upper-lower)*ring/axial,
      storedV:mesh.positions[3*index+2],eligible:ring!==0&&ring!==axial};
  });
  const binding={version:1,source:study.hash,checksum:sha256Checksum(bytes),orientation:study.orientation,
    seam:study.seam,vertices};
  return {mesh,bytes,binding,hash:structuralHash(binding)};
}
export type CatenoidMesh=ReturnType<typeof bindCatenoidMesh>;
export function checkCatenoidMesh(study:CatenoidStudy,linked:CatenoidMesh){
  const expected=bindCatenoidMesh(study);
  if(linked.hash!==expected.hash||structuralHash(linked.binding)!==expected.hash||
    sha256Checksum(linked.bytes)!==expected.binding.checksum||
    sha256Checksum(encodeMeshBuffers(linked.mesh))!==expected.binding.checksum)
    throw Error("Source, seam, locator or Mesh bytes changed.");
}
