import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { findWolframScript, stopOwnedProcess, localWolframArgs, QUALIFICATION_KERNEL_SECONDS, QUALIFICATION_TIMEOUT_MS } from "../wolfram/localProcess";
import { validRequest, type Provider, type Request } from "../../shared/mathExecution";

function command(provider: Provider, rootDir:string, packaged:boolean, qualification:boolean) {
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
  if (provider === "wolfram") {
    if (packaged) throw Error("Development only");
    const executable = findWolframScript();
    if (!executable) throw Error("WolframScript not installed");
    return [executable, ...localWolframArgs(executable), "-timeout", String(qualification ? QUALIFICATION_KERNEL_SECONDS : 25), "-charset", "UTF8", "-file", path.join(rootDir, "wolfram", "math-execution.wls")];
  }
  throw Error("Unsupported provider");
}

type WorkerOwner={id:number;once(event:"destroyed",stop:()=>void):unknown;removeListener(event:"destroyed",stop:()=>void):unknown};
export function cancelWorker(owner:number,id:string){
  const child=active.get(owner+"/"+id);
  if(child)stopOwnedProcess(child);
}
export function workersBusy(){return active.size>=4;}
const active = new Map<string, ChildProcess>();
export function invokeWorker(owner:WorkerOwner, rootDir:string, packaged:boolean, provider: Provider, id: string, input: Request | { method: "probe" }, qualification = false) {
  if(input.method!=="probe"&&!validRequest(provider,input))throw Error("Invalid request");
  const key = owner.id + "/" + id;
  if (active.size >= 4 || active.has(key)) throw Error("Runtime unavailable or busy");
  const [file, ...args] = command(provider,rootDir,packaged,qualification);
  if (provider === "wolfram") args.push(JSON.stringify(input));
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true, detached: process.platform !== "win32", shell: false });
    active.set(key, child);
    let output = "", diagnostic = "", bytes = 0;
    const stop = () => stopOwnedProcess(child);
    const timer = setTimeout(() => { stop(); reject(Error("Runtime timed out")); }, provider === "wolfram" && qualification ? QUALIFICATION_TIMEOUT_MS : provider === "sage" ? 75000 : 30000);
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
      const message = diagnostic + output.slice(0, 2048);
      if (provider === "wolfram" && /activat/i.test(message)) return reject(Error("Not activated"));
      if (provider === "wolfram" && /licen[cs]/i.test(message)) return reject(Error("License unavailable"));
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
    child.stdin.end(provider === "wolfram" ? "" : JSON.stringify(input) + "\n");
  });
}
