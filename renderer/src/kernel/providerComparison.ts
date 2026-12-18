import { executeMath, providers, routes, type Policy, type Inventory } from "./mathRuntime";
import { validRequest, supported, type MathBridge, type Provider, type Request } from "../../../src/shared/mathExecution";
import { check, numericCheck } from "./mathVerification";

export type Run = Awaited<ReturnType<typeof executeMath>>;
export function unavailable(p:Provider,r:Request,policy:Policy,inventory:Inventory) {
  if (p==="wolfram" && (policy.offline || policy.openSource)) return "Excluded by offline or open-source policy";
  if (!supported(p,r.method)) return "Unsupported operation";
  if (!validRequest(p,r)) return "Unsupported input shape or domain";
  if (!inventory[p]?.available) return inventory[p]?.reason || "Runtime not discovered";
  try { routes(r,{...policy,provider:p,verify:false,fallback:false},inventory); }
  catch(e) { return (e as Error).message; }
  return null;
}
export function agreement(a:Run,b:Run) {
  const x=a.primary,y=b.primary;
  if (x.backendId===y.backendId || x.jobId===y.jobId || x.evidence.inputHash!==y.evidence.inputHash)
    return check("inconclusive","Comparison","Two independent jobs on the same input are required.");
  if ([x,y].some(job=>job.evidence.check.status==="discrepant"))
    return check("discrepant","Comparison","An independent check failed.");
  if (a.request.method==="quadrature") {
    const [u]=x.output.value as number[], [v]=y.output.value as number[];
    return numericCheck(u,v,1e-9*Math.max(1,Math.abs(u),Math.abs(v)),"Integral comparison");
  }
  if (a.request.method==="factor" && [x,y].every(job=>job.evidence.check.status==="proven"))
    return check("proven","Factor products","Both products reconstruct the input.");
  if(x.evidence.outputHash!==y.evidence.outputHash)
    return check("discrepant","Comparison","Normalized outputs differ. Equivalent forms may require further checking.");
  return [x,y].every(job=>job.evidence.check.status==="proven")
    ? check("proven","Comparison","Matching outputs with independent exact checks.")
    : check("inconclusive","Comparison","Outputs agree. The independent checks do not establish proof.");
}
export async function compareProviders(request:Request, policy:Policy, inventory:Inventory,
    bridge:MathBridge|undefined, signal:AbortSignal, selected:readonly Provider[]=providers) {
  const rows=await Promise.all(providers.filter(p=>selected.includes(p)).map(async provider=>{
    const reason=unavailable(provider,request,policy,inventory);
    if(reason) return {provider,run:null,result:check("unavailable",provider,reason)};
    try {
      const run=await executeMath(request,{...policy,provider,verify:false,fallback:false},inventory,bridge,signal);
      return {provider,run,result:run.primary.evidence.check};
    } catch(e) {
      signal.throwIfAborted();
      return {provider,run:null,result:check("inconclusive",provider,(e as Error).message)};
    }
  }));
  signal.throwIfAborted();
  const reference=rows.find(r=>r.run)?.run;
  return rows.map(row=>({...row,comparison:reference && row.run && row.run!==reference ? agreement(reference,row.run):null}));
}
