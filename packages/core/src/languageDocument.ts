import {sha256Checksum} from "./documentIdentity";
export const languageProfiles=["WL-Core","WL-Graphics","WL-UI","WL-Notebook","M3D"] as const;
export type LanguageProfile=typeof languageProfiles[number];
export type LanguageGrammar="scene-script"|"journey"|"math3d";
export type LanguageEffect="pure"|"session"|"preview"|"project-write"|"external";
export type LanguageMetadata={grammar:LanguageGrammar;version:number;profiles:readonly LanguageProfile[];extensions?:readonly string[]};
export type LanguageBuffer={sessionId:string;sourceId:string;original:Uint8Array;sourceHash:string;
  metadata:LanguageMetadata;text:string;readOnly:boolean;reason?:string};
export function validateReservedHeads(heads:readonly string[]){
  const seen=new Set<string>();
  for(const name of heads){
    if(!/^[A-Za-z][A-Za-z0-9]*$/.test(name)||seen.has(name.toLowerCase()))throw Error("Invalid or colliding head "+name);
    seen.add(name.toLowerCase());
  }
}
export function openLanguageBuffer(bytes:Uint8Array,host:LanguageGrammar|undefined,sourceId:string,sessionId:string,
  metadata?:LanguageMetadata):LanguageBuffer{
  if(!host&&!metadata)throw Error("Choose Scene Script, Journey or Math3D before opening this source.");
  if(!sourceId||!sessionId||bytes.length>1048576)throw Error("Invalid source identity or size.");
  const meta=structuredClone(metadata??{grammar:host!,version:1,profiles:host==="math3d"?[...languageProfiles]:[]});
  if(!["scene-script","journey","math3d"].includes(meta.grammar)||!Number.isSafeInteger(meta.version)||meta.version<1||
    (host&&host!==meta.grammar)||!Array.isArray(meta.profiles)||new Set(meta.profiles).size!==meta.profiles.length||
    meta.profiles.some(p=>!languageProfiles.includes(p))||((meta.grammar==="math3d")!==!!meta.profiles.length)||
    (meta.extensions!==undefined&&(!Array.isArray(meta.extensions)||meta.extensions.some(x=>typeof x!=="string"||!x))))
    throw Error("Invalid language metadata or conflicting host.");
  const reason=meta.version!==1?"Unsupported language version":meta.extensions?.length?"Required extensions unavailable":undefined;
  return {sourceId,sessionId,metadata:meta,original:bytes.slice(),sourceHash:sha256Checksum(bytes),
    text:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes),readOnly:!!reason,reason};
}
export function saveLanguageBuffer(buffer:LanguageBuffer,text=buffer.text){
  if(buffer.readOnly)throw Error(buffer.reason);
  const bytes=new TextEncoder().encode(text);
  if(bytes.length>1048576)throw Error("Source exceeds 1 MiB.");
  return {metadata:structuredClone(buffer.metadata),bytes,sourceHash:sha256Checksum(bytes)};
}
/** Source history is portable. Bindings, result snapshots and execution permissions are never restored here. */
export function readCommandHistory(json:string){
  if(json.length>100000)throw Error("History too large.");
  const data=JSON.parse(json);
  if(data?.grammar!=="math3d"||data.version!==1||!Array.isArray(data.cells)||data.cells.length>64||
    data.cells.some((s:unknown)=>typeof s!=="string"||s.length>1024)||
    Object.keys(data).some(k=>!["grammar","version","cells"].includes(k)))throw Error("Invalid command history.");
  return data.cells as string[];
}
