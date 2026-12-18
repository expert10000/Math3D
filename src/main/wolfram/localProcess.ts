import { createHash } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";

function isFile(file: string) {
  try { return statSync(file).isFile(); }
  catch { return false; }
}

/** Check only known vendor directories. Never walk arbitrary drives or execute a probe here. */
export function findWindowsWolframScript(roots: readonly string[]): string | undefined {
  for (const root of new Set(roots)) {
    if (!path.isAbsolute(root)) continue;
    const vendor = path.join(root, "Wolfram Research");
    const standalone = path.join(vendor, "WolframScript", "wolframscript.exe");
    if (isFile(standalone)) return standalone;
    for (const product of ["Wolfram Engine", "Wolfram", "Mathematica", "WolframScript"]) {
      const base = path.join(vendor, product);
      let versions: string[];
      try { versions = readdirSync(base); }
      catch { continue; }
      versions = versions.filter(v => /^\d+(?:\.\d+){1,3}$/.test(v))
        .sort((a,b) => b.localeCompare(a,"en",{numeric:true}));
      for (const version of versions) {
        const candidate = path.join(base,version,"wolframscript.exe");
        if (isFile(candidate)) return candidate;
      }
    }
  }
}

export function findWolframScript(env = process.env): string | undefined {
  const file = process.platform === "win32" ? "wolframscript.exe" : "wolframscript";
  const configured = env.MATH3D_WOLFRAMSCRIPT?.trim().replace(/^"(.+)"$/, "$1");
  if (configured) return path.isAbsolute(configured) && isFile(configured) ? configured : undefined;

  const directories = (env.PATH ?? "").split(path.delimiter).map(dir => dir.replace(/^"|"$/g, ""));
  const found = directories.filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, file)).find(isFile);
  if (found || process.platform !== "win32") return found;
  return findWindowsWolframScript([env.ProgramW6432, env.ProgramFiles, env["ProgramFiles(x86)"],
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, "Programs")].filter((dir): dir is string => !!dir));
}

/** Both Wolfram routes must use the same local kernel. Do not send a kernel path in job data. */
export function localWolframArgs(executable: string, env = process.env) {
  const configured = env.MATH3D_WOLFRAM_KERNEL?.trim().replace(/^"(.+)"$/, "$1");
  if (configured && (!path.isAbsolute(configured) || !isFile(configured)))
    throw Error("MATH3D_WOLFRAM_KERNEL must point to an existing absolute kernel executable path.");
  const adjacent = path.join(path.dirname(executable), "WolframKernel.exe");
  const kernel = configured || (path.basename(executable).toLowerCase() === "wolframscript.exe" &&
    isFile(adjacent) ? adjacent : undefined);
  return kernel ? ["-local", kernel] : ["-local"];
}

// Each diagnostic launches a fresh kernel. Interactive IPC keeps its shorter deadlines.
export const QUALIFICATION_TIMEOUT_MS = 100_000;
export const QUALIFICATION_KERNEL_SECONDS = 90;

export function stopOwnedProcess(child: ChildProcess) {
  const pid = child.pid;
  if (!pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32" && process.env.SystemRoot) {
    const terminator = spawn(path.join(process.env.SystemRoot, "System32", "taskkill.exe"),
      ["/pid", String(pid), "/t", "/f"], { windowsHide: true, stdio: "ignore" });
    terminator.once("error", () => child.kill());
    terminator.once("close", code => { if (code !== 0) child.kill(); });
  } else {
    try { process.kill(-pid, "SIGKILL"); } catch { child.kill(); }
  }
}

type FailureCode="WL_UNAVAILABLE"|"WL_KERNEL"|"WL_LICENSE"|"WL_TIMEOUT"|"WL_CANCELLED"|
  "WL_OUTPUT_LIMIT"|"WL_EXIT"|"WL_START";
type Failure={ok:false;code:FailureCode;message:string};
type Reply=Failure|{ok:true;stdout:string};
const fail=(code:FailureCode,reason:string):Failure=>({ok:false,code,message:code+" · "+reason});

export function wolframEnvironment(executable:string) {
  const local=localWolframArgs(executable);
  const describe=(file:string)=>{
    const info=statSync(file);
    return [path.resolve(file),info.size,info.mtimeMs];
  };
  // No activation data, user environment dump or raw path in the fingerprint.
  const identity=[process.platform,process.arch,describe(executable),local[1]?describe(local[1]):"auto"];
  return {local,fingerprint:createHash("sha256").update(JSON.stringify(identity)).digest("hex")};
}

function diagnostic(text:string) {
  if(/location could not be determined|kernelpath|no wolfram product/i.test(text))
    return fail("WL_KERNEL","WolframScript found no local kernel. Check its configured path.");
  if(/activat(?:ion|e|ed)|please sign in|licen[cs]e|entitlement|mathematica password|wolfram id/i.test(text))
    return fail("WL_LICENSE","Check local Wolfram Engine activation and license availability.");
  if(/\$TimedOut|\$Aborted/.test(text))return fail("WL_TIMEOUT","Wolfram stopped before completing the job.");
}

/** Main-process only. Every job gets its own process tree. Wait for close before
 * releasing its slot, even after cancellation, timeout or excessive output. */
export function superviseLocalProcess(executable:string,cwd:string,args:string[],timeoutMs:number,
  signal:AbortSignal,maxBytes:number):Promise<Reply> {
  const cancelled=()=>fail("WL_CANCELLED","Wolfram computation cancelled.");
  if(signal.aborted)return Promise.resolve(cancelled());
  return new Promise(resolve=>{
    const child=spawn(executable,args,{cwd,windowsHide:true,shell:false,stdio:["ignore","pipe","pipe"],
      detached:process.platform!=="win32"});
    const stdout:Buffer[]=[],stderr:Buffer[]=[];
    const details=()=>Buffer.concat([...stderr,...stdout]).toString("utf8");
    let received=0,stopped:Failure|undefined;
    function stop(reason:Failure) {
      if(stopped)return;
      stopped=reason;
      stopOwnedProcess(child);
    }
    const abort=()=>stop(cancelled());
    signal.addEventListener("abort",abort,{once:true});
    const timer=setTimeout(()=>stop(diagnostic(details())??
      fail("WL_TIMEOUT","Wolfram did not respond within "+timeoutMs/1000+" seconds.")),timeoutMs);
    function collect(target:Buffer[],chunk:Buffer) {
      if(stopped)return;
      received+=chunk.length;
      if(received>maxBytes)stop(fail("WL_OUTPUT_LIMIT","Wolfram exceeded the output limit."));
      else target.push(chunk);
    }
    child.stdout.on("data",chunk=>collect(stdout,chunk));
    child.stderr.on("data",chunk=>collect(stderr,chunk));
    child.once("error",()=>{stopped??=fail("WL_START","Could not start WolframScript.");});
    child.once("close",code=>{
      clearTimeout(timer);
      signal.removeEventListener("abort",abort);
      if(stopped)return resolve(stopped);
      const output=Buffer.concat(stdout).toString("utf8");
      // A successful JSON record contains kernelPath, which is also a CLI error keyword.
      const error=diagnostic(code===0 && /^\s*(?:MATH3D_|[{"\[]|4\s*$)/.test(output)
        ?Buffer.concat(stderr).toString("utf8"):details());
      if(error)return resolve(error);
      if(code!==0)return resolve(fail("WL_EXIT","WolframScript failed with exit code "+code+"."));
      resolve({ok:true,stdout:output});
    });
  });
}

export async function runLocalWolfram(executable:string,cwd:string,mode:string[],kernelSeconds:number,
  timeoutMs:number,signal:AbortSignal,qualification=false,maxBytes=96*1024) {
  if(qualification){
    timeoutMs=QUALIFICATION_TIMEOUT_MS;
    kernelSeconds=QUALIFICATION_KERNEL_SECONDS;
  }
  try {
    const {local,fingerprint}=wolframEnvironment(executable);
    const args=[...local,"-timeout",String(kernelSeconds),"-charset","UTF8",...mode];
    const reply=await superviseLocalProcess(executable,cwd,args,timeoutMs,signal,maxBytes);
    return {...reply,fingerprint};
  } catch(error) {
    return fail("WL_KERNEL",error instanceof Error?error.message:"Invalid local kernel.");
  }
}
