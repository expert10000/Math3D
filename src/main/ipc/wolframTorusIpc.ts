import { app, ipcMain, type IpcMainInvokeEvent } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";
import { findWolframScript, runWolframTorus } from "../wolfram/torusRunner";
import type { WolframTorusReply } from "../../shared/wolframTorusContract";

const isMainFrame = (event: IpcMainInvokeEvent) => event.senderFrame === event.sender.mainFrame;

export function registerWolframTorusIpc() {
  const script = path.join(app.getAppPath(), "wolfram", "torus-curvature.wls");
  let active: { id: string; owner: number; controller: AbortController } | undefined;

  function runtime() {
    if (app.isPackaged) return { message: "Wolfram experimentation is available in the Math3D development build." };
    if (!existsSync(script)) return { message: "The Wolfram torus operation is missing from this checkout." };
    const executable = findWolframScript();
    return executable ? { executable, message: "WolframScript found. Running the operation checks local kernel activation." }
      : { message: "Install and activate a local Wolfram Engine, or configure WolframScript, to run this operation." };
  }

  ipcMain.handle("wolfram:torus-status", event => {
    if (!isMainFrame(event)) return { available: false, message: "Open Scientific Computation in the Math3D window." };
    const state = runtime();
    return { available: !!state.executable, message: state.message };
  });

  ipcMain.handle("wolfram:torus-run", async (event, id: unknown): Promise<WolframTorusReply> => {
    if (!isMainFrame(event) || typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) {
      return { ok: false, message: "Invalid torus job request." };
    }
    const state = runtime();
    if (!state.executable) return { ok: false, message: state.message };
    if (active) return { ok: false, message: "A Wolfram torus job is already running. Wait for it to finish or cancel it." };

    const owner = event.sender;
    const controller = new AbortController();
    active = { id, owner: owner.id, controller };
    const abort = () => controller.abort();
    owner.once("destroyed", abort);
    try {
      return await runWolframTorus(state.executable, script, controller.signal);
    } catch {
      return { ok: false, message: "Math3D could not run the local Wolfram torus operation." };
    } finally {
      owner.removeListener("destroyed", abort);
      active = undefined;
    }
  });

  ipcMain.handle("wolfram:torus-cancel", (event, id: unknown) => {
    if (isMainFrame(event) && active?.id === id && active?.owner === event.sender.id) active?.controller.abort();
  });
  app.on("before-quit", () => active?.controller.abort());
}
