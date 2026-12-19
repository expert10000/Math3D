// The host supplies the channel. A runtime probe, activation or local receipt
// cannot grant permission to ship, embed or host a provider.
type Deployment="source-development"|"installed-local"|"bundled"|"hosted";
export function wolframDeploymentAllowed(channel:Deployment,packaged:boolean){
  return packaged===false&&channel==="source-development";
}
export function requireWolframDevelopment(packaged:boolean){
  if(!wolframDeploymentAllowed(packaged?"installed-local":"source-development",packaged))
    throw Error("WL_DENIED · Development only. Wolfram execution is disabled in this build.");
}

type Route="portable"|"torus"|"qualification";
type Policy={provider:string;offline:boolean;openSource:boolean;fallback:boolean;verify:boolean};
type Admission={owner:number;jobId:string;capability:string;route:Route;mode:string;timeoutMs:number;
  maxOutputBytes:number;startedAt:number;state:"running"|"closed"};
const history:Admission[]=[];
const active=new Set<string>();

/** Renderer values can restrict the fixed host capability, never choose a command,
 * increase its budget or supply the owner. Records deliberately omit math inputs. */
export function admitWolfram(owner:number,jobId:string,route:Route,capability:string,raw:unknown,packaged:boolean) {
  const policy=raw as Policy;
  requireWolframDevelopment(packaged);
  if(!["portable","torus","qualification"].includes(route)||!Number.isSafeInteger(owner)||owner<0||!jobId||jobId.length>128||
    !policy||policy.offline!==false||policy.openSource!==false||
    !["auto","native","python","sage","wolfram"].includes(policy.provider)||
    typeof policy.fallback!=="boolean"||typeof policy.verify!=="boolean"||
    (policy.provider!=="auto"&&policy.provider!=="wolfram"&&!policy.fallback&&
      !(route==="portable"&&policy.verify)))throw Error("WL_DENIED · Local Wolfram execution excluded by policy.");
  const key=owner+"/"+jobId;
  if(active.has(key)||active.size>=4)throw Error("WL_BUSY · Wolfram job already active.");
  const mode=policy.provider==="auto"?"Auto":policy.fallback?"Prefer":"Pinned";
  const record:Admission={owner,jobId,route,mode,capability,startedAt:Date.now(),state:"running",
    timeoutMs:route==="qualification"?100000:route==="portable"?30000:capability==="probe"?16000:45000,
    maxOutputBytes:route==="torus"?98304:65536};
  active.add(key);
  history.push(record);
  if(history.length>128)history.splice(history.findIndex(r=>r.state==="closed"),1);
  return {budget:{timeoutMs:record.timeoutMs,maxOutputBytes:record.maxOutputBytes},
    close(){if(record.state==="running"){active.delete(key);record.state="closed";}}};
}
export function wolframDispatchHistory(){return history.map(r=>({...r}));}
