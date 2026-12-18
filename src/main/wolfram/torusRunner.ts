import { readWolframQualification } from "./qualificationResult";
import { spawn } from "node:child_process";
import {findWolframScript,stopOwnedProcess,localWolframArgs,QUALIFICATION_TIMEOUT_MS,QUALIFICATION_KERNEL_SECONDS} from "./localProcess";
export {findWolframScript,stopOwnedProcess};
import path from "node:path";
import { isWolframTorusResult, type WolframTorusInput, type WolframTorusReply, type WolframTorusRuntime } from "../../shared/wolframTorusContract";

const RESULT_PREFIX = "MATH3D_WOLFRAM_TORUS ";

const MAX_OUTPUT_BYTES = 96 * 1024;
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
  return { ok: false, message: "Wolfram did not return a complete torus result that passed Math3D’s reference checks." };
}

type ProcessReply = { ok: true; stdout: string; diagnostic: string; exitCode: number | null }
  | { ok: false; message: string };

function runLocalWolfram(executable: string, cwd: string, mode: string[], kernelSeconds: number, timeoutMs: number,
  signal: AbortSignal, qualification = false): Promise<ProcessReply> {
  if (signal.aborted) return Promise.resolve({ ok: false, message: "Wolfram computation cancelled." });
  if (qualification) {
    timeoutMs = QUALIFICATION_TIMEOUT_MS;
    kernelSeconds = QUALIFICATION_KERNEL_SECONDS;
  }
  let args: string[];
  try { args = [...localWolframArgs(executable), "-timeout", String(kernelSeconds), "-charset", "UTF8", ...mode]; }
  catch (error) { return Promise.resolve({ok:false, message: error instanceof Error ? error.message : "Invalid local kernel."}); }
  return new Promise(resolve => {
    const child = spawn(executable, args, {
      cwd, windowsHide: true, shell: false,
      stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32",
    });
    let received = 0;
    let stopped: string | undefined;
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];

    const stop = (message: string) => {
      if (stopped) return;
      stopped = message;
      stopOwnedProcess(child);
    };
    const abort = () => stop("Wolfram computation cancelled.");
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => {
      const diagnostic = Buffer.concat([...stderr, ...stdout]).toString("utf8");
      stop(runtimeDiagnostic(diagnostic) ?? `Wolfram did not respond within ${timeoutMs / 1000} seconds.`);
    }, timeoutMs);
    const collect = (target: Buffer[], chunk: Buffer) => {
      if (stopped) return;
      received += chunk.length;
      if (received > MAX_OUTPUT_BYTES) stop("Wolfram exceeded the output limit for the torus operation.");
      else target.push(chunk);
    };
    child.stdout.on("data", (chunk: Buffer) => collect(stdout, chunk));
    child.stderr.on("data", (chunk: Buffer) => collect(stderr, chunk));
    child.once("error", () => { stopped ??= "Math3D could not start the configured WolframScript executable."; });
    child.once("close", code => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (stopped) return resolve({ ok: false, message: stopped });
      const output = Buffer.concat(stdout).toString("utf8");
      resolve({ ok: true, stdout: output, diagnostic: `${Buffer.concat(stderr).toString("utf8")}\n${output}`, exitCode: code });
    });
  });
}

function runtimeDiagnostic(diagnostic: string): string | undefined {
  if (/location could not be determined|kernelpath|no wolfram product/i.test(diagnostic)) {
    return "WolframScript found no local kernel. Install Wolfram Engine or configure its kernel path.";
  }
  if (/activation|please sign in|license|entitlement|mathematica password|wolfram id/i.test(diagnostic)) {
    return "Activate the local Wolfram Engine or Mathematica installation, then check the engine again.";
  }
}

export async function probeWolframKernel(executable: string, cwd: string, signal: AbortSignal, qualification = false): Promise<WolframTorusRuntime> {
  const reply = await runLocalWolfram(executable, cwd, ["-code", "2+2"], 12, 16_000, signal, qualification);
  if (!reply.ok) return { available: false, message: reply.message };
  if (reply.exitCode === 0 && reply.stdout.trim() === "4") {
    return { available: true, message: "Local Wolfram kernel ready." };
  }
  return { available: false, message: runtimeDiagnostic(reply.diagnostic) ??
    "The local Wolfram kernel could not start. Check WolframScript configuration and activation." };
}

export async function runWolframTorus(executable: string, scriptPath: string, input: WolframTorusInput, signal: AbortSignal, qualification = false): Promise<WolframTorusReply> {
  const { major, minor, sampleCount } = input;
  const mode = ["-file", scriptPath, String(major), String(minor), String(sampleCount)];
  const reply = await runLocalWolfram(executable, path.dirname(scriptPath), mode, 35, TIMEOUT_MS, signal, qualification);
  if (!reply.ok) return reply;
  if (reply.exitCode === 0 && reply.stdout.split(/\r?\n/).some(line => line.startsWith(RESULT_PREFIX))) {
    return readWolframTorusOutput(reply.stdout, input);
  }
  const message = runtimeDiagnostic(reply.diagnostic) ??
    (reply.exitCode === 3 || /\$TimedOut|\$Aborted/i.test(reply.diagnostic)
      ? "Wolfram stopped before producing a complete exact result."
      : `WolframScript finished without a torus result${reply.exitCode === null ? "." : ` (exit ${reply.exitCode}).`}`);
  return { ok: false, message };
}

/** Fixed local development diagnostic. Keep arbitrary Wolfram code outside the host API. */
export async function runWolframQualification(executable: string, root: string, signal: AbortSignal) {
  const cwd = path.join(root, "wolfram");
  const reply = await runLocalWolfram(executable, cwd, ["-file", path.join(cwd,"qualification.wls")], 25, 30_000, signal, true);
  if (!reply.ok) throw Error(reply.message);
  if (reply.exitCode !== 0) throw Error(runtimeDiagnostic(reply.diagnostic) ?? "Wolfram qualification failed.");
  return readWolframQualification(reply.stdout);
}

export async function runWolframExactValues(executable:string, root:string, signal:AbortSignal) {
  const cwd=path.join(root,"wolfram");
  const reply=await runLocalWolfram(executable,cwd,["-file",path.join(cwd,"exact-values.wls")],25,30000,signal,true);
  if(!reply.ok)throw Error(reply.message);
  const prefix="MATH3D_VALUES ";
  const records=reply.stdout.split(/\r?\n/).filter(line=>line.startsWith(prefix));
  if(reply.exitCode!==0 || records.length!==1)throw Error("Expected one exact Wolfram result.");
  return JSON.parse(records[0].slice(prefix.length)) as unknown;
}
