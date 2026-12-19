import {structuralHash} from "@math3d/core";
import {validateJourney,type Receipt} from "./mathJourney";
import type {Inventory} from "./mathRuntime";

const key="math3d.journey.archive.v1";
export function auditReceipt(receipt:Receipt,inventory:Inventory){
  const {journey,manifest,records}=receipt;
  validateJourney(journey);
  if(manifest.version!==1||manifest.sourceHash!==structuralHash(journey)||manifest.backend!==journey.policy.provider||
    !Array.isArray(records)||records.length!==journey.steps.length||manifest.results.length!==records.length)
    throw Error("Source or step count changed");
  let checked=0;
  records.forEach((r,i)=>{
    const step=journey.steps[i],pin=manifest.results[i],other=r.run?.comparison;
    if(r.id!==step.id||pin.id!==step.id||pin.hash!==structuralHash([r.value,r.check?.status??null,r.plot??null])||
      pin.comparison!==(other?other.backendId+"@"+other.backendVersion:null))throw Error("Changed step "+step.id);
    if(["differentiate","solve","evaluate","integrate","quadrature"].includes(step.op)&&!r.run)throw Error("Missing execution");
    if(r.run){
      const {primary,source,request}=r.run;
      if(source.generation!==journey.revision||source.revision!==journey.revision||
        source.structuralHash!==manifest.sourceHash||primary.backendId!==manifest.backend||primary.backendVersion!==manifest.backendVersion||
        structuralHash(primary.output.value)!==structuralHash(r.value)||structuralHash(primary.evidence.check)!==structuralHash(r.check)||
        (journey.policy.verify&&r.run.verified!==true))throw Error("Inconsistent job "+step.id);
      for(const job of [primary,...(other?[other]:[])]){
        if(job.jobId!==job.evidence.jobId||job.evidence.inputHash!==structuralHash(request)||
          job.evidence.outputHash!==structuralHash(job.output))throw Error("Changed evidence "+step.id);
      }
    }
    if(r.check&&["proven","numerical-agreement","certified"].includes(r.check.status)&&!["show","verify"].includes(step.op))checked++;
  });
  const runtime=inventory[manifest.backend];
  const status=!runtime?.available?"Unavailable":runtime.version!==manifest.backendVersion?"Version changed":
    records.some(r=>{const c=r.run?.comparison;if(!c)return false;
      const p=inventory[c.backendId as keyof Inventory];return !p?.available||p.version!==c.backendVersion;})?"Comparison runtime changed":"Ready to replay";
  return {checked,status};
}
export function archive(storage:Storage):Receipt[]{
  const raw=storage.getItem(key)??"[]";
  if(raw.length>2000000)throw Error("Archive too large");
  const items=JSON.parse(raw);
  if(!Array.isArray(items)||items.length>10)throw Error("Invalid archive");
  return items.map(({receipt,hash})=>{
    if(structuralHash(receipt)!==hash)throw Error("Archive integrity mismatch");
    auditReceipt(receipt,{});
    return receipt;
  });
}
export function retain(storage:Storage,value:Receipt){
  const receipt:Receipt=JSON.parse(JSON.stringify(value));
  auditReceipt(receipt,{});
  const entries=[receipt,...archive(storage)].slice(0,10).map(receipt=>({receipt,hash:structuralHash(receipt)}));
  while(JSON.stringify(entries).length>2000000){
    if(entries.length===1)throw Error("Export receipt instead");
    entries.pop();
  }
  storage.setItem(key,JSON.stringify(entries));
  window.dispatchEvent(new Event("journey-saved"));
}
