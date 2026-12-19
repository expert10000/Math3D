import {admitWolfram,requireWolframDevelopment} from "../wolfram/dispatch";
import { spawn } from "node:child_process";
import path from "node:path";
import { findWolframScript, stopOwnedProcess, runLocalWolfram } from "../wolfram/localProcess";
import { validRequest, type Provider, type Request } from "../../shared/mathExecution";

function command(provider: Provider, rootDir:string) {
  const root = path.join(rootDir, "services", "math-execution");
  if (provider === "python") {
    const executable = process.env.MATH3D_SCIENTIFIC_PYTHON || (process.platform === "win32" ? "python.exe" : "python3");
    return [executable, "-I", path.join(root, "python_worker.py")];
  }
  if (provider === "sage") {
    const script = path.join(root, "sage_worker.py");
    if (process.platform === "win32" && !process.env.MATH3D_SAGE) {
      const file = script.replace(/^([a-z]):/i, (_, drive: string) => "/mnt/" + drive.toLowerCase()).replace(/\\/g, "/");
      return ["wsl.exe", "--exec", "sage", "-python", file];
    }
    return [process.env.MATH3D_SAGE || "sage", "-python", script];
  }
  throw Error("Unsupported provider");
}

type WorkerOwner={id:number;once(event:"destroyed",stop:()=>void):unknown;removeListener(event:"destroyed",stop:()=>void):unknown};
export function cancelWorker(owner:number,id:string){
  active.get(owner+"/"+id)?.();
}
export function workersBusy(){return active.size>=4;}
const active = new Map<string, ()=>void>();
export function invokeWorker(owner:WorkerOwner, rootDir:string, packaged:boolean, provider: Provider, id: string, input: Request | { method: "probe" }, qualification = false, policy?:unknown, measureWorker=false) {
  if(input.method!=="probe"&&!validRequest(provider,input))throw Error("Invalid request");
  // Only the CLI benchmark sets this after validation. Renderer requests cannot set it.
  const payload=measureWorker?{...input,measureWorker:true}:input;
  const key = owner.id + "/" + id;
  if (active.size >= 4 || active.has(key)) throw Error("Runtime unavailable or busy");
  if(provider==="wolfram") {
    requireWolframDevelopment(packaged);
    const executable=findWolframScript();
    if(!executable)throw Error("WL_UNAVAILABLE · WolframScript not installed");
    const mode=["-file",path.join(rootDir,"wolfram","math-execution.wls"),JSON.stringify(payload)];
    const admission=admitWolfram(owner.id,id,qualification?"qualification":"portable",input.method,policy,packaged);
    const controller=new AbortController();
    const stop=()=>controller.abort();
    active.set(key,stop);
    owner.once("destroyed",stop);
    const cwd=path.join(rootDir,"wolfram");
    const {timeoutMs,maxOutputBytes}=admission.budget;
    return runLocalWolfram(executable,cwd,mode,25,timeoutMs,controller.signal,qualification,maxOutputBytes)
      .then(reply=>{
        if(!reply.ok)throw Error(reply.message);
        if(controller.signal.aborted)throw Error("WL_CANCELLED · Wolfram computation cancelled.");
        try {
          const value=JSON.parse(reply.stdout);
          if(value==="math3d-worker-busy")throw Error();
          return value as unknown;
        } catch {throw Error("WL_PROTOCOL · Malformed worker response");}
      }).finally(()=>{
        admission.close();
        owner.removeListener("destroyed",stop);
        active.delete(key);
      });
  }
  const [file,...args]=command(provider,rootDir);
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true, detached: process.platform !== "win32", shell: false });
    let output = "", diagnostic = "", bytes = 0;
    const stop = () => stopOwnedProcess(child);
    active.set(key,stop);
    const timer = setTimeout(() => { stop(); reject(Error("Runtime timed out")); }, provider === "sage" ? 75000 : 30000);
    owner.once("destroyed", stop);
    child.on("error", () => reject(Error("Runtime not installed")));
    child.stdout.on("data", chunk => {
      bytes += chunk.length;
      if (bytes > 65536) { stop(); reject(Error("Output limit exceeded")); }
      else output += chunk.toString();
    });
    child.stderr.on("data", chunk => { diagnostic = (diagnostic + chunk.toString()).slice(-2048); });
    child.once("close", code => {
      clearTimeout(timer);
      owner.removeListener("destroyed", stop);
      active.delete(key);
      if (code !== 0) {
        const dependency = /No module named ['"](numpy|sympy|scipy|sage|mpmath)['"]/.exec(diagnostic);
        return reject(Error(dependency ? "Missing dependency " + dependency[1] : "Worker failed or dependency unavailable"));
      }
      try {
        const value = JSON.parse(output);
        if (value === "math3d-worker-busy") throw Error();
        resolve(value);
      } catch { reject(Error("Malformed worker response")); }
    });
    child.stdin.on("error", stop);
    child.stdin.end(JSON.stringify(payload) + "\n");
  });
}
