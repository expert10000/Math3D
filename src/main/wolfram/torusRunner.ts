import { readWolframQualification } from "./qualificationResult";
import {findWolframScript,stopOwnedProcess,runLocalWolfram} from "./localProcess";
export {findWolframScript,stopOwnedProcess};
import path from "node:path";
import { isWolframTorusResult, type WolframTorusInput, type WolframTorusReply, type WolframTorusRuntime } from "../../shared/wolframTorusContract";

const RESULT_PREFIX = "MATH3D_WOLFRAM_TORUS ";

const TIMEOUT_MS = 45_000;

export function readWolframTorusOutput(stdout: string, input: WolframTorusInput): WolframTorusReply {
  const records = stdout.split(/\r?\n/).filter(line => line.startsWith(RESULT_PREFIX));
  if (records.length === 1) {
    try {
      const result: unknown = JSON.parse(records[0].slice(RESULT_PREFIX.length));
      if (isWolframTorusResult(result, input)) return { ok: true, result };
    } catch {
      // Malformed protocol output is reported as a failed run.
    }
  }
  return { ok: false, message: "Wolfram did not return a complete torus result that passed Math3D’s reference checks. (WL_PROTOCOL)" };
}

export async function probeWolframKernel(executable: string, cwd: string, signal: AbortSignal, qualification = false): Promise<WolframTorusRuntime> {
  const reply = await runLocalWolfram(executable, cwd, ["-code", "2+2"], 12, 16_000, signal, qualification);
  if (!reply.ok) return { available: false, message: reply.message };
  if (reply.stdout.trim() === "4") {
    return { available: true, message: "Local Wolfram kernel ready." };
  }
  return { available: false, message: "WL_PROTOCOL · Expected 4 from the local kernel." };
}

export async function runWolframTorus(executable: string, scriptPath: string, input: WolframTorusInput, signal: AbortSignal, qualification = false): Promise<WolframTorusReply> {
  const { major, minor, sampleCount } = input;
  const mode = ["-file", scriptPath, String(major), String(minor), String(sampleCount)];
  const reply = await runLocalWolfram(executable, path.dirname(scriptPath), mode, 35, TIMEOUT_MS, signal, qualification);
  if (!reply.ok) return reply;
  if (reply.stdout.split(/\r?\n/).some(line => line.startsWith(RESULT_PREFIX))) {
    return readWolframTorusOutput(reply.stdout, input);
  }
  return {ok:false,message:"WL_PROTOCOL · Missing torus result."};
}

/** Fixed local development diagnostic. Keep arbitrary Wolfram code outside the host API. */
export async function runWolframQualification(executable: string, root: string, signal: AbortSignal) {
  const cwd = path.join(root, "wolfram");
  const reply = await runLocalWolfram(executable, cwd, ["-file", path.join(cwd,"qualification.wls")], 25, 30_000, signal, true);
  if (!reply.ok) throw Error(reply.message);
  return readWolframQualification(reply.stdout);
}

export async function runWolframExactValues(executable:string, root:string, signal:AbortSignal) {
  const cwd=path.join(root,"wolfram");
  const reply=await runLocalWolfram(executable,cwd,["-file",path.join(cwd,"exact-values.wls")],25,30000,signal,true);
  if(!reply.ok)throw Error(reply.message);
  const prefix="MATH3D_VALUES ";
  const records=reply.stdout.split(/\r?\n/).filter(line=>line.startsWith(prefix));
  if(records.length!==1)throw Error("WL_PROTOCOL · Expected one exact Wolfram result.");
  return JSON.parse(records[0].slice(prefix.length)) as unknown;
}
