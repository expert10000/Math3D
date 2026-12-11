import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { isWolframTorusResult, WOLFRAM_TORUS_INPUT, type WolframTorusReply } from "../../shared/wolframTorusContract";

const RESULT_PREFIX = "MATH3D_WOLFRAM_TORUS ";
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

export function readWolframTorusOutput(stdout: string): WolframTorusReply {
  const records = stdout.split(/\r?\n/).filter(line => line.startsWith(RESULT_PREFIX));
  if (records.length === 1) {
    try {
      const result: unknown = JSON.parse(records[0].slice(RESULT_PREFIX.length));
      if (isWolframTorusResult(result)) return { ok: true, result };
    } catch {
      // Malformed protocol output is reported as a failed run.
    }
  }
  return { ok: false, message: "Wolfram did not return a complete torus result that passed Math3D’s reference checks." };
}

function stopOwnedProcess(child: ChildProcess) {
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

export async function runWolframTorus(executable: string, scriptPath: string, signal: AbortSignal): Promise<WolframTorusReply> {
  if (signal.aborted) return { ok: false, message: "Wolfram computation cancelled." };
  const { major, minor, sampleCount } = WOLFRAM_TORUS_INPUT;
  // Kernel configuration stays with the locally installed WolframScript. The renderer sends only a job ID.
  const args = ["-local", "-timeout", "35", "-charset", "UTF8", "-file", scriptPath, String(major), String(minor), String(sampleCount)];
  return new Promise(resolve => {
    const child = spawn(executable, args, {
      cwd: path.dirname(scriptPath), windowsHide: true, shell: false,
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
    const timer = setTimeout(() => stop("Wolfram did not complete the torus computation within 45 seconds."), TIMEOUT_MS);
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
      if (code === 0 && output.split(/\r?\n/).some(line => line.startsWith(RESULT_PREFIX))) {
        return resolve(readWolframTorusOutput(output));
      }
      const diagnostic = `${Buffer.concat(stderr).toString("utf8")}\n${output}`;
      const message = /activation|please sign in|license|entitlement|mathematica password/i.test(diagnostic)
        ? "Activate the local Wolfram Engine or Mathematica installation, then run again."
        : /location could not be determined|kernelpath|no wolfram product/i.test(diagnostic)
          ? "WolframScript found no local kernel. Install Wolfram Engine or configure its kernel path, then run again."
          : code === 3 || /\$TimedOut|\$Aborted/i.test(diagnostic)
            ? "Wolfram stopped before producing a complete exact result."
            : `WolframScript finished without a torus result${code === null ? "." : ` (exit ${code}).`}`;
      resolve({ ok: false, message });
    });
  });
}
