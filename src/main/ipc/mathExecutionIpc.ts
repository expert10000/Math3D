import { app, ipcMain, type IpcMainInvokeEvent } from "electron";
import {validRequest,type Provider,type Request} from "../../shared/mathExecution";
import {cancelWorker,invokeWorker,workersBusy} from "./mathWorker";

function invoke(event:IpcMainInvokeEvent,provider:Provider,id:string,input:Request|{method:"probe"},policy:unknown){
  if(event.senderFrame!==event.sender.mainFrame)throw Error("Invalid caller");
  return invokeWorker(event.sender,app.isPackaged?process.resourcesPath:app.getAppPath(),app.isPackaged,provider,id,input,false,policy);
}

export function registerMathExecutionIpc() {
  ipcMain.handle("math:probe", async (event, provider: Provider, policy:unknown) => {
    try {
      const version = await invoke(event, provider, "probe-" + provider, { method: "probe" },policy);
      if (typeof version !== "string" || !version.trim() || version.length > 80) throw Error("Invalid runtime version");
      return { available: true, version };
    } catch (error) {
      return { available: false, version: "", reason: (error as Error).message };
    }
  });
  ipcMain.handle("math:run", (event, provider: Provider, id: string, input: Request, policy:unknown) => {
    if (typeof id !== "string" || !/^job-[a-zA-Z0-9-]{1,90}$/.test(id) || !validRequest(provider, input))
      throw Error("Invalid mathematical request");
    if (workersBusy()) return "math3d-worker-busy";
    return invoke(event, provider, id, input, policy);
  });
  ipcMain.handle("math:cancel", (event, id: string) => {
    if (event.senderFrame !== event.sender.mainFrame || typeof id !== "string" ||
        !/^(?:job-[a-zA-Z0-9-]{1,90}|probe-(?:sage|python|wolfram))$/.test(id)) return;
    cancelWorker(event.sender.id,id);
  });
}
