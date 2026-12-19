import {execFile} from "node:child_process";
import {promisify} from "node:util";
import path from "node:path";
export async function sageFactorDomains(root:string,signal:AbortSignal){
  const script=path.join(root,"services","math-execution","sage_factor_domains.py");
  const wsl=process.platform==="win32"&&!process.env.MATH3D_SAGE;
  const file=wsl?script.replace(/^([a-z]):/i,(_,d:string)=>"/mnt/"+d.toLowerCase()).replace(/\\/g,"/"):script;
  const executable=wsl?"wsl.exe":process.env.MATH3D_SAGE||"sage";
  const {stdout}=await promisify(execFile)(executable,[...(wsl?["--exec","sage"]:[]),"-python",file],
    {signal,timeout:75000,maxBuffer:65536,encoding:"utf8",windowsHide:true});
  const prefix="MATH3D_FACTOR ",line=stdout.trim();
  if(!line.startsWith(prefix)||/[\r\n]/.test(line))throw Error("Expected one Sage factor record.");
  return JSON.parse(line.slice(prefix.length)) as unknown;
}
