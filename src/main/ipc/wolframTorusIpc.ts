import {admitWolfram,wolframDeploymentAllowed} from "../wolfram/dispatch";
import { app, ipcMain, shell, type IpcMainInvokeEvent } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { findWolframScript, probeWolframKernel, runWolframTorus } from "../wolfram/torusRunner";
import { isWolframTorusRequest, type WolframTorusReply, type WolframTorusRuntime } from "../../shared/wolframTorusContract";

const isMainFrame = (event: IpcMainInvokeEvent) => event.senderFrame === event.sender.mainFrame;

export function registerWolframTorusIpc() {
  const script = path.join(app.getAppPath(), "wolfram", "torus-curvature.wls");
  let active: { id: string; owner: number; controller: AbortController } | undefined;
  let probe: { controller: AbortController; result: Promise<WolframTorusRuntime> } | undefined;

  function runtime() {
    if (!wolframDeploymentAllowed("source-development",app.isPackaged)) return { message: "Wolfram experimentation is available in the Math3D development build." };
    if (!existsSync(script)) return { message: "The Wolfram torus operation is missing from this checkout." };
    const executable = findWolframScript();
    return executable ? { executable, message: "WolframScript found. Running the operation checks local kernel activation." }
      : { message: "Install and activate a local Wolfram Engine, or configure WolframScript, to run this operation." };
  }

  ipcMain.handle("wolfram:torus-status", (event, checkKernel: unknown, policy:unknown) => {
    if (!isMainFrame(event)) return { available: false, message: "Open Scientific Computation in the Math3D window." };
    const state = runtime();
    if (!state.executable || checkKernel !== true) return { available: !!state.executable, message: state.message };
    if (active) return { available: false, message: "A local Wolfram computation is running." };
    if (probe) return {available:false,message:"WL_BUSY · Kernel check in progress."};
    let admission:ReturnType<typeof admitWolfram>;
    try{admission=admitWolfram(event.sender.id,"torus-probe","torus","probe",policy,app.isPackaged);}
    catch(error){return {available:false,message:(error as Error).message};}
    {
      const controller = new AbortController();
      const abort=()=>controller.abort();
      event.sender.once("destroyed",abort);
      const result = probeWolframKernel(state.executable, path.dirname(script), controller.signal)
        .catch(() => ({ available: false, message: "Math3D could not check the local Wolfram kernel." }))
        .finally(() => { admission.close();event.sender.removeListener("destroyed",abort);probe = undefined; });
      probe = { controller, result };
    }
    return probe.result;
  });

  ipcMain.handle("wolfram:torus-setup", async event => {
    if (isMainFrame(event)) await shell.openExternal("https://support.wolfram.com/46069");
  });

  ipcMain.handle("wolfram:torus-run", async (event, request: unknown, policy:unknown): Promise<WolframTorusReply> => {
    if (!isMainFrame(event) || !isWolframTorusRequest(request)) {
      return { ok: false, message: "Invalid torus job request." };
    }
    const state = runtime();
    if (!state.executable) return { ok: false, message: state.message };
    if (active) return { ok: false, message: "A Wolfram torus job is already running. Wait for it to finish or cancel it." };
    if (probe) return { ok: false, message: "Wait for the local kernel check to finish, then run again." };

    const owner = event.sender;
    let admission:ReturnType<typeof admitWolfram>;
    try{admission=admitWolfram(owner.id,request.jobId,"torus","surface.differential-geometry.exact",policy,app.isPackaged);}
    catch(error){return {ok:false,message:(error as Error).message};}
    const controller = new AbortController();
    active = { id: request.jobId, owner: owner.id, controller };
    const abort = () => controller.abort();
    owner.once("destroyed", abort);
    try {
      return await runWolframTorus(state.executable, script, request.input, controller.signal);
    } catch {
      return { ok: false, message: "Math3D could not run the local Wolfram torus operation." };
    } finally {
      admission.close();
      owner.removeListener("destroyed", abort);
      active = undefined;
    }
  });

  ipcMain.handle("wolfram:torus-cancel", (event, id: unknown) => {
    if (isMainFrame(event) && active?.id === id && active?.owner === event.sender.id) active?.controller.abort();
  });
  app.on("before-quit", () => {
    active?.controller.abort();
    probe?.controller.abort();
  });
}
