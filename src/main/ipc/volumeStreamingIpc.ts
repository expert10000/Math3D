import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import { VolumeStreamStore } from "../volume/streamSource";
import type { VolumeStreamRequest, VolumeStreamResponse, VolumeStreamScanRequest } from "../../shared/volumeStreaming";

export function registerVolumeStreamingIpc() {
  const store=new VolumeStreamStore(),watched=new Set<number>(),opening=new Set<number>();
  const trusted=(event:IpcMainInvokeEvent)=>{
    if(event.sender.isDestroyed()||event.senderFrame!==event.sender.mainFrame||!BrowserWindow.fromWebContents(event.sender))throw new Error("Untrusted Volume file request.");
  };
  const failure=(error:unknown):VolumeStreamResponse<never>=>({ok:false,error:error instanceof Error?error.message:String(error),cancelled:error instanceof Error&&error.name==="AbortError"});
  ipcMain.handle("volumeStream:open",async event=>{
    const owner=event.sender.id;
    if(opening.has(owner))return {ok:false,error:"A Volume file dialog is already open."};
    opening.add(owner);
    try {
      trusted(event);
      const window=BrowserWindow.fromWebContents(event.sender);if(!window)throw new Error("Volume window is unavailable.");
      if(!watched.has(owner)) {
        watched.add(owner);event.sender.once("destroyed",()=>{watched.delete(owner);void store.closeOwner(owner).catch(()=>{});});
      }
      const selected=await dialog.showOpenDialog(window,{title:"Open Streamed Volume",filters:[{name:"Seekable Volume",extensions:["raw","npy","json"]}],properties:["openFile","multiSelections"]});
      if(selected.canceled)return {ok:false,cancelled:true,error:"Streamed Volume opening cancelled."};
      if(event.sender.isDestroyed())throw new Error("Volume window was closed.");
      const value=await store.open(owner,selected.filePaths);
      if(event.sender.isDestroyed()){await store.closeOwner(owner);throw new Error("Volume window was closed.");}
      return {ok:true,value};
    } catch(error){return failure(error);} finally {opening.delete(owner);}
  });
  ipcMain.handle("volumeStream:read",async(event,request:VolumeStreamRequest)=>{
    try {trusted(event);return {ok:true,value:await store.read(event.sender.id,request)};} catch(error){return failure(error);}
  });
  ipcMain.handle("volumeStream:scan", async (event, request: VolumeStreamScanRequest) => {
    try {
      trusted(event);
      const frame = event.senderFrame;
      const value = await store.scan(event.sender.id, request, progress => {
        if (!event.sender.isDestroyed() && frame === event.sender.mainFrame) frame?.send("volumeStream:scanProgress", progress);
      });
      return { ok: true, value };
    } catch (error) { return failure(error); }
  });
  ipcMain.handle("volumeStream:cancel",(event,sourceId:string,requestId:string)=>{try{trusted(event);store.cancel(event.sender.id,sourceId,requestId);}catch{/* Already closed. */}});
  ipcMain.handle("volumeStream:close",async(event,sourceId:string)=>{try{trusted(event);await store.close(event.sender.id,sourceId);}catch{/* Already closed. */}});
}
