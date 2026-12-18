import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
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
