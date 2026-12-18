import path from "node:path";
import {randomUUID} from "node:crypto";
import {admitWolfram} from "../../src/main/wolfram/dispatch";
import {runLocalWolfram} from "../../src/main/wolfram/localProcess";
import {checkPatchRadii,compareSurfaceForms} from "../../renderer/src/kernel/wolframSurfaceForms";

export async function qualifyPatches(executable:string,root:string,permission:unknown,signal:AbortSignal,
  radius:number,tube:number){
  checkPatchRadii(radius,tube);
  const cwd=path.join(root,"wolfram");
  const admission=admitWolfram(0,randomUUID(),"qualification","surface.forms",permission,false);
  try{
    const reply=await runLocalWolfram(executable,cwd,["-file",path.join(cwd,"surface-forms.wls"),String(radius),String(tube)],
      90,admission.budget.timeoutMs,signal,true,admission.budget.maxOutputBytes);
    if(!reply.ok)throw Error(reply.message);
    const prefix="MATH3D_FORMS ",line=reply.stdout.trim();
    if(!line.startsWith(prefix)||/[\r\n]/.test(line))throw Error("WL_PROTOCOL · Expected one patch record");
    return compareSurfaceForms(JSON.parse(line.slice(prefix.length)),{radius,tube});
  }finally{admission.close();}
}
