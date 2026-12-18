import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { isWolframTorusResult, type WolframTorusInput, type WolframTorusReply, type WolframTorusRuntime } from "../../shared/wolframTorusContract";

const RESULT_PREFIX = "MATH3D_WOLFRAM_TORUS ";
const READY_MARKER = "MATH3D_WOLFRAM_READY";
const MAX_OUTPUT_BYTES = 96 * 1024;
const TIMEOUT_MS = 45_000;

export function findWolframScript(env = process.env): string | undefined {
  const file = process.platform === "win32" ? "wolframscript.exe" : "wolframscript";
  const configured = env.MATH3D_WOLFRAMSCRIPT?.trim();
  if (configured) return path.isAbsolute(configured) && existsSync(configured) ? configured : undefined;

  const directories = (env.PATH ?? "").split(path.delimiter).map(dir => dir.replace(/^"|"$/g, ""));
  if (process.platform === "win32" && env.ProgramFiles) {
    directories.push(path.join(env.ProgramFiles, "Wolfram Research", "WolframScript"));
  }
  return directories.filter(dir => path.isAbsolute(dir)).map(dir => path.join(dir, file)).find(existsSync);
}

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

type ProcessReply = { ok: true; stdout: string; diagnostic: string; exitCode: number | null }
  | { ok: false; message: string };

function runLocalWolfram(executable: string, cwd: string, mode: string[], kernelSeconds: number, timeoutMs: number,
  signal: AbortSignal): Promise<ProcessReply> {
  if (signal.aborted) return Promise.resolve({ ok: false, message: "Wolfram computation cancelled." });
  const args = ["-local", "-timeout", String(kernelSeconds), "-charset", "UTF8", ...mode];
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
    const timer = setTimeout(() => stop(`Wolfram did not respond within ${timeoutMs / 1000} seconds.`), timeoutMs);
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

export async function probeWolframKernel(executable: string, cwd: string, signal: AbortSignal): Promise<WolframTorusRuntime> {
  const reply = await runLocalWolfram(executable, cwd, ["-code", `Print["${READY_MARKER}"]`], 12, 16_000, signal);
  if (!reply.ok) return { available: false, message: reply.message };
  if (reply.exitCode === 0 && reply.stdout.split(/\r?\n/).some(line => line.trim() === READY_MARKER)) {
    return { available: true, message: "Local Wolfram kernel ready." };
  }
  return { available: false, message: runtimeDiagnostic(reply.diagnostic) ??
    "The local Wolfram kernel could not start. Check WolframScript configuration and activation." };
}

export async function runWolframTorus(executable: string, scriptPath: string, input: WolframTorusInput, signal: AbortSignal): Promise<WolframTorusReply> {
  const { major, minor, sampleCount } = input;
  const mode = ["-file", scriptPath, String(major), String(minor), String(sampleCount)];
  const reply = await runLocalWolfram(executable, path.dirname(scriptPath), mode, 35, TIMEOUT_MS, signal);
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
