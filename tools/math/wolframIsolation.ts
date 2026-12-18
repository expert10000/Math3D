import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { runLocalWolfram } from "../../src/main/wolfram/localProcess";

// Probe only. A PID reported by an external program is never a termination target.
function running(pid:number) {
  try { process.kill(pid,0); return true; }
  catch(error) {
    if((error as NodeJS.ErrnoException).code==="ESRCH")return false;
    throw error;
  }
}
export async function checkWolframIsolation(script:string,root:string,signal:AbortSignal) {
  signal.throwIfAborted();
  const cwd=path.join(root,"wolfram"), file=path.join(cwd,"isolation.wls");
  const directory=mkdtempSync(path.join(tmpdir(),"math3d-wolfram-"));
  const ready=path.join(directory,"kernel-ready.txt");
  const job=new AbortController();
  const stop=()=>job.abort();
  signal.addEventListener("abort",stop,{once:true});
  let pid=0;
  try {
    const poll=setInterval(()=>{
      try {
        const record=readFileSync(ready,"ascii");
        if(!/^[1-9]\d{0,9}\r?\n$/.test(record))return;
        const id=Number(record.trim());
        if(id<=1 || id===process.pid || !running(id))return;
        pid=id;
        stop();
      } catch { /* Wait for the complete readiness record within the job deadline. */ }
    },100);
    const cancelled=await runLocalWolfram(script,cwd,["-file",file,ready,"wait"],90,100000,job.signal,true)
      .finally(()=>clearInterval(poll));
    signal.throwIfAborted();
    if(cancelled.ok || cancelled.code!=="WL_CANCELLED" || !pid)
      throw Error(cancelled.ok?"Expected cancellation of a running kernel.":cancelled.message);
    for(let i=0;i<50 && running(pid);i++)await delay(100,undefined,{signal});
    if(running(pid))throw Error("Kernel still present after cancellation.");
    const fresh=await runLocalWolfram(script,cwd,["-file",file,"check"],90,100000,signal,true);
    if(!fresh.ok)throw Error(fresh.message);
    const match=/^MATH3D_FRESH ([1-9]\d{0,9})$/.exec(fresh.stdout.trim());
    if(!match || Number(match[1])===pid || !("fingerprint" in cancelled) || cancelled.fingerprint!==fresh.fingerprint)
      throw Error("Could not verify a clean subsequent kernel in the same environment.");
    return {cancelled:cancelled.code,terminatedPid:pid,freshPid:Number(match[1]),clean:true};
  } finally {
    signal.removeEventListener("abort",stop);
    rmSync(directory,{recursive:true,force:true});
  }
}
