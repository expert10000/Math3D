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
