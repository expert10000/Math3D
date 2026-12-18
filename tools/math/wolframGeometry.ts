import path from "node:path";
import {randomUUID} from "node:crypto";
import {admitWolfram} from "../../src/main/wolfram/dispatch";
import {runLocalWolfram} from "../../src/main/wolfram/localProcess";

export async function geometryWire(executable:string,root:string,permission:unknown,signal:AbortSignal,
  kind:"field"|"solid"|"chain"|"factor"|"numeric"|"oscillator"|"heat"){
  const cwd=path.join(root,"wolfram");
  const admission=admitWolfram(0,randomUUID(),"qualification","geometry."+kind,permission,false);
  try{
    const reply=await runLocalWolfram(executable,cwd,["-file",path.join(cwd,({oscillator:"oscillator.wls",heat:"heat.wls",field:"field-transfer.wls",solid:"solid-measures.wls",chain:"chain-matrices.wls",factor:"factor-domains.wls",numeric:"numerical-reference.wls"})[kind])],
      90,admission.budget.timeoutMs,signal,true,admission.budget.maxOutputBytes);
    if(!reply.ok)throw Error(reply.message);
    const prefix="MATH3D_"+kind.toUpperCase()+" ",line=reply.stdout.trim();
    if(!line.startsWith(prefix)||/[\r\n]/.test(line))throw Error("Expected one geometry record.");
    return JSON.parse(line.slice(prefix.length)) as unknown;
  }finally{admission.close();}
}
