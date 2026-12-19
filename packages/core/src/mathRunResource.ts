import {canonicalJsonStringify as json,isStructuralHash,sha256Checksum} from "./documentIdentity";
import {requireBoundedMathData} from "./mathematicalCertificate";
import type {MixedWorkspaceArtifact} from "./mixedWorkspace";

export const MATH_RESOURCE_ROLES=["math-definition","math-output","math-run","science-execution","torus-alignment","catenoid-study"] as const;
type Role=typeof MATH_RESOURCE_ROLES[number];
export type MathResourceReference={role:Role;id:string;checksum:string;byteLength:number};
export function mathResourceReference(artifact:MixedWorkspaceArtifact):MathResourceReference {
  const role=artifact.handle.role as Role,id=artifact.handle.artifactId;
  const {contentHash,byteLength}=artifact;
  if(!MATH_RESOURCE_ROLES.includes(role)||artifact.handle.kind!=="other"||!isStructuralHash(contentHash)||
    id!==role+":"+contentHash||!byteLength||byteLength>131072)throw Error("Invalid math resource reference "+id);
  return {role,id,checksum:contentHash,byteLength};
}
export function mathResource(role:Role,data:unknown) {
  const payload={version:1,role,data};
  requireBoundedMathData(payload);
  const bytes=new TextEncoder().encode(json(payload)),contentHash=sha256Checksum(bytes);
  const artifact:MixedWorkspaceArtifact={handle:{kind:"other",role,artifactId:role+":"+contentHash},
    contentHash,byteLength:bytes.length};
  return {bytes,artifact,id:artifact.handle.artifactId};
}
export function readMathResource(ref:MathResourceReference,bytes:Uint8Array) {
  if(bytes.length!==ref.byteLength||bytes.length>131072||sha256Checksum(bytes)!==ref.checksum)
    throw Error("Math resource checksum mismatch "+ref.id);
  const text=new TextDecoder("utf8",{fatal:true}).decode(bytes),payload=JSON.parse(text);
  requireBoundedMathData(payload);
  if(payload?.version!==1||payload.role!==ref.role||!payload.data||typeof payload.data!=="object"||
    Object.keys(payload).length!==3||text!==json(payload))throw Error("Malformed math resource "+ref.id);
  return payload.data as unknown;
}
