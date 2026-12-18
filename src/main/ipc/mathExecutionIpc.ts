import { app, ipcMain, type IpcMainInvokeEvent } from "electron";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { findWolframScript, stopOwnedProcess } from "../wolfram/torusRunner";
import { validRequest, type Provider, type Request } from "../../shared/mathExecution";

function command(provider: Provider) {
  const root = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), "services", "math-execution");
  if (provider === "python") {
    const executable = process.env.MATH3D_SCIENTIFIC_PYTHON || (process.platform === "win32" ? "python.exe" : "python3");
    return [executable, "-I", path.join(root, "python_worker.py")];
  }
  if (provider === "sage") {
    const script = path.join(root, "sage_worker.py");
    if (process.platform === "win32" && !process.env.MATH3D_SAGE) {
      const file = script.replace(/^([a-z]):/i, (_, drive: string) => "/mnt/" + drive.toLowerCase()).replaceAll("\\", "/");
      return ["wsl.exe", "--exec", "sage", "-python", file];
    }
    return [process.env.MATH3D_SAGE || "sage", "-python", script];
  }
  if (provider === "wolfram") {
    if (app.isPackaged) throw Error("Development only");
    const executable = findWolframScript();
    if (!executable) throw Error("WolframScript not installed");
    return [executable, "-local", "-timeout", "25", "-charset", "UTF8", "-file", path.join(app.getAppPath(), "wolfram", "math-execution.wls")];
  }
  throw Error("Unsupported provider");
}

const active = new Map<string, ChildProcess>();
function invoke(event: IpcMainInvokeEvent, provider: Provider, id: string, input: Request | { method: "probe" }) {
  const owner = event.sender;
  const key = owner.id + "/" + id;
  if (event.senderFrame !== owner.mainFrame || active.size >= 4 || active.has(key)) throw Error("Runtime unavailable or busy");
  const [file, ...args] = command(provider);
  if (provider === "wolfram") args.push(JSON.stringify(input));
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true, detached: process.platform !== "win32", shell: false });
    active.set(key, child);
    let output = "", diagnostic = "", bytes = 0;
    const stop = () => stopOwnedProcess(child);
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

export function registerMathExecutionIpc() {
  ipcMain.handle("math:probe", async (event, provider: Provider) => {
    try {
      const version = await invoke(event, provider, "probe-" + provider, { method: "probe" });
      if (typeof version !== "string" || !version.trim() || version.length > 80) throw Error("Invalid runtime version");
      return { available: true, version };
    } catch (error) {
      return { available: false, version: "", reason: (error as Error).message };
    }
  });
  ipcMain.handle("math:run", (event, provider: Provider, id: string, input: Request) => {
    if (typeof id !== "string" || !/^job-[a-zA-Z0-9-]{1,90}$/.test(id) || !validRequest(provider, input))
      throw Error("Invalid mathematical request");
    if (active.size >= 4) return "math3d-worker-busy";
    return invoke(event, provider, id, input);
  });
  ipcMain.handle("math:cancel", (event, id: string) => {
    if (event.senderFrame !== event.sender.mainFrame || typeof id !== "string" ||
        !/^(?:job-[a-zA-Z0-9-]{1,90}|probe-(?:sage|python|wolfram))$/.test(id)) return;
    const child = active.get(event.sender.id + "/" + id);
    if (child) stopOwnedProcess(child);
  });
}
