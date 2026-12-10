import { useEffect, useRef, useState } from "react";
import type { VolumeDataset } from "../scene/datasets";
import type { VolumeStreamSource, VolumeStreamTriple } from "../../../src/shared/volumeStreaming";
import { streamedRegionDataset, VolumeRegionLoader } from "../volume/streamedRegion";

const bytes=(count:number)=>`${(count/1024/1024).toLocaleString(undefined,{maximumFractionDigits:2})} MiB`;
export function VolumeStreamingPanel({hidden,dataset,onLoad}:{hidden:boolean;dataset:VolumeDataset;onLoad?:(dataset:VolumeDataset)=>void}) {
  const [source,setSource]=useState<VolumeStreamSource|null>(null),[opening,setOpening]=useState(false),[busy,setBusy]=useState(false);
  const [origin,setOrigin]=useState<VolumeStreamTriple>([0,0,0]),[size,setSize]=useState<VolumeStreamTriple>([64,64,64]),[component,setComponent]=useState(0);
  const [message,setMessage]=useState("Open a RAW or NPY file, then load a bounded region.");
  const sourceRef=useRef<VolumeStreamSource|null>(null),loaderRef=useRef<VolumeRegionLoader|null>(null),generation=useRef(0);
  const pendingRef=useRef<{dataset:VolumeDataset}|null>(null);
  const currentDatasetRef=useRef(dataset);currentDatasetRef.current=dataset;
  useEffect(()=>()=>{generation.current++;pendingRef.current=null;loaderRef.current?.dispose();loaderRef.current=null;
    if(sourceRef.current)void window.volumeStream?.close(sourceRef.current.id);sourceRef.current=null;},[]);
  useEffect(()=>{
    if(pendingRef.current&&pendingRef.current.dataset!==dataset){loaderRef.current?.cancel();setMessage("Active Volume changed. Pending region load cancelled.");}
  },[dataset]);
  const invalidate=()=>{if(pendingRef.current){loaderRef.current?.cancel();setMessage("Region settings changed. Pending load cancelled.");}};
  const openSource=async()=>{
    const api=window.volumeStream;if(!api)return;
    const token=++generation.current;setOpening(true);setMessage("Opening file metadata…");
    try {
      const response=await api.open();
      if(token!==generation.current){if(response.ok)void api.close(response.value.id);return;}
      if(!response.ok){setMessage(response.error);return;}
      sourceRef.current=response.value;setSource(response.value);setOrigin([0,0,0]);setComponent(0);
      setSize(response.value.metadata.dimensions.map(n=>Math.min(64,n)) as VolumeStreamTriple);
      setMessage("File opened. Choose a region and load it for viewing.");
    } catch(error){if(token===generation.current)setMessage(`Open failed: ${String(error)}`);}
    finally{if(token===generation.current)setOpening(false);}
  };
  const closeSource=async()=>{
    generation.current++;loaderRef.current?.cancel();const current=sourceRef.current;sourceRef.current=null;setSource(null);
    if(current)await window.volumeStream?.close(current.id);
    setMessage("File closed. The loaded region remains available.");
  };
  const load=async()=>{
    const api=window.volumeStream;if(!api||!source||!onLoad)return;
    const token=generation.current,pending={dataset};pendingRef.current=pending;setBusy(true);setMessage("Reading region…");
    const loader=loaderRef.current??=new VolumeRegionLoader(api);
    try {
      const response=await loader.load({sourceId:source.id,requestId:crypto.randomUUID(),origin:[...origin],size:[...size],component});
      if(token!==generation.current||pendingRef.current!==pending)return;
      if(!response.ok){setMessage(response.error);return;}
      if(currentDatasetRef.current!==pending.dataset){setMessage("Active Volume changed. Region result withheld.");return;}
      const next=streamedRegionDataset(source,response.value);onLoad(next);
      setMessage(`Loaded ${size.join(" × ")} region (${bytes(next.grid.scalars.byteLength)}). Analysis and export cover this region only.`);
    } catch(error){if(token===generation.current)setMessage(`Region load failed: ${String(error)}`);}
    finally{if(pendingRef.current===pending){pendingRef.current=null;setBusy(false);}}
  };
  const valid=source&&size.every((n,i)=>Number.isSafeInteger(n)&&n>0&&n<=128&&Number.isSafeInteger(origin[i])&&origin[i]>=0&&origin[i]+n<=source.metadata.dimensions[i]);
  return <div hidden={hidden}><section data-testid="volume-streaming-panel" style={{border:"1px solid #d8e2ef",borderRadius:10,padding:12,display:"grid",gap:9}}>
    <strong>File-backed regions</strong>
    <span style={{fontSize:11}}>View large RAW and C-order NPY files by loading regions of up to 128 samples per axis.</span>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      <button type="button" data-testid="volume-stream-open" disabled={!window.volumeStream||opening||busy} onClick={()=>void openSource()}>Open streamed file…</button>
      {source&&<button type="button" onClick={()=>void closeSource()}>Close file</button>}
      {busy&&<button type="button" data-testid="volume-stream-cancel" onClick={()=>{loaderRef.current?.cancel();setMessage("Cancelling region load…");}}>Cancel load</button>}
    </div>
    {!window.volumeStream&&<span style={{fontSize:11}}>File-backed region reads are available in the desktop app.</span>}
    {source&&<>
      <div data-testid="volume-stream-source" style={{fontSize:11,overflowWrap:"anywhere"}}>{source.fileName} · {source.metadata.dimensions.join(" × ")} · {bytes(source.byteLength)} on disk</div>
      <label style={{display:"grid",gap:4,fontSize:11}}>Source component<select aria-label="Streamed Volume component" value={component} onChange={event=>{invalidate();setComponent(Number(event.target.value));}}>
        {Array.from({length:source.metadata.components},(_,i)=><option key={i} value={i}>Component {i+1} of {source.metadata.components}</option>)}
      </select></label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:5}}>
        {([0,1,2] as const).map(axis=><label key={axis} style={{display:"grid",gap:3,fontSize:11}}>Start {"XYZ"[axis]} (index)
          <input type="number" aria-label={`Stream region start ${"XYZ"[axis]}`} min={0} max={source.metadata.dimensions[axis]-1} value={origin[axis]} onChange={event=>{invalidate();setOrigin(previous=>previous.map((n,i)=>i===axis?Number(event.target.value):n) as VolumeStreamTriple);}} style={{width:"100%",minWidth:0}} />
        </label>)}
        {([0,1,2] as const).map(axis=><label key={axis} style={{display:"grid",gap:3,fontSize:11}}>Size {"XYZ"[axis]}
          <input type="number" aria-label={`Stream region size ${"XYZ"[axis]}`} min={1} max={128} value={size[axis]} onChange={event=>{invalidate();setSize(previous=>previous.map((n,i)=>i===axis?Number(event.target.value):n) as VolumeStreamTriple);}} style={{width:"100%",minWidth:0}} />
        </label>)}
      </div>
      {!valid&&<span style={{fontSize:11}}>Region must fit the file dimensions; each size must be from 1 to 128.</span>}
      <button type="button" data-testid="volume-stream-load" disabled={!valid||busy||opening||!onLoad} onClick={()=>void load()}>Load region</button>
      <strong style={{fontSize:11}}>Analysis, isosurfaces and exports apply to the loaded region, not the whole file.</strong>
      {dataset.streamed?.source.id===source.id&&<details style={{fontSize:11}}><summary>Loaded region read diagnostics</summary>
        <div data-testid="volume-stream-read-diagnostics">Read {dataset.streamed.bytesRead} bytes · largest read {dataset.streamed.maxReadBytes} bytes · resident scalar view {dataset.grid.scalars.byteLength} bytes.</div>
      </details>}
    </>}
    <div role="status" data-testid="volume-stream-status" style={{fontSize:11}}>{message}</div>
  </section></div>;
}
