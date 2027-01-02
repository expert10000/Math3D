import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { app, ipcMain, type IpcMainInvokeEvent } from "electron";
import { rhProviderCommand, type RHProviderReply, type RHProviderRequest } from "../../shared/rhProviderContract";

type Active = { finish: (reply: RHProviderReply) => void; };

export function registerRHProviderIpc() {
  const jobs = new Map<number, Active>();
  const trusted = (event: IpcMainInvokeEvent) =>
    event.senderFrame === event.sender.mainFrame && event.senderFrame?.url.startsWith("file:");
  ipcMain.handle("rh-provider:cancel", (event) => {
    if (trusted(event)) jobs.get(event.sender.id)?.finish({ status: "cancelled", reason: "Cancelled by user." });
  });
  ipcMain.handle("rh-provider:run", async (event, request: RHProviderRequest): Promise<RHProviderReply> => {
    if (!trusted(event)) return { status: "unavailable", reason: "Local Python is available in the desktop workspace." };
    const command = rhProviderCommand(request);
    if (!command) return { status: "failure", reason: "Invalid provider request or work limit." };
    const id = event.sender.id;
    if (jobs.has(id) || jobs.size >= 2) return { status: "failure", reason: "A local provider is already running." };
    const script = path.join(app.isPackaged ? process.resourcesPath : app.getAppPath(), "scripts", command.file);
    if (!existsSync(script)) return { status: "unavailable", reason: "The local RH provider script is missing." };
    return new Promise(resolve => {
      const child = spawn(process.env.MATH3D_RH_PYTHON || "python", [script, ...command.args], {
        shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
      });
      let output = "", diagnostic = "", done = false;
      const abandoned = () => finish({ status: "cancelled", reason: "The workspace window closed." });
      const deadline = setTimeout(() => finish({ status: "failure", reason: "Provider exceeded its 45-second limit." }), 45_000);
      function finish(reply: RHProviderReply) {
        if (done) return;
        done = true;
        clearTimeout(deadline);
        event.sender.removeListener("destroyed", abandoned);
        if (child.exitCode === null && child.signalCode === null) child.kill();
        resolve(reply);
      }
      jobs.set(id, { finish });
      event.sender.once("destroyed", abandoned);
      child.on("error", () => finish({ status: "unavailable", reason: "Could not start local Python." }));
      child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
        output += chunk;
        if (output.length > 512_000) finish({ status: "failure", reason: "Provider output exceeded the receipt limit." });
      });
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => { diagnostic = (diagnostic + chunk).slice(-2000); });
      child.on("close", code => {
        jobs.delete(id);
        if (done) return;
        try {
          if (code === 0 || (request.kind === "rectangle" && (code === 1 || code === 2)))
            return finish({ status: "returned", receipt: JSON.parse(output) });
        } catch { /* Invalid output falls through to the diagnostic. */ }
        finish({ status: "failure", reason: diagnostic.trim() || "Local provider did not return a valid receipt." });
      });
    });
  });
}
