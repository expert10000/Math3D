import { useEffect, useRef, useState } from "react";
import type { VolumeDataset } from "../scene/datasets";
import {
  VOLUME_STREAM_MAX_THRESHOLDS, type VolumeStreamScan, type VolumeStreamScanRequest,
  type VolumeStreamSource, type VolumeStreamTriple,
} from "../../../src/shared/volumeStreaming";
import { streamedRegionDataset, VolumeRegionLoader } from "../volume/streamedRegion";

const bytes=(count:number)=>`${(count/1024/1024).toLocaleString(undefined,{maximumFractionDigits:2})} MiB`;
type PendingScan = { request: VolumeStreamScanRequest; invalidated: boolean };

export function VolumeStreamingPanel({hidden,dataset,onLoad}:{hidden:boolean;dataset:VolumeDataset;onLoad?:(dataset:VolumeDataset)=>void}) {
  const [source,setSource]=useState<VolumeStreamSource|null>(null),[opening,setOpening]=useState(false),[busy,setBusy]=useState(false);
  const [origin,setOrigin]=useState<VolumeStreamTriple>([0,0,0]),[size,setSize]=useState<VolumeStreamTriple>([64,64,64]),[component,setComponent]=useState(0);
  const [message,setMessage]=useState("Open a RAW or NPY file, then load a bounded region.");
  const [thresholdTexts, setThresholdTexts] = useState(["0"]);
  const [scanMessage, setScanMessage] = useState("");
  const [scanProgress, setScanProgress] = useState(0);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanResult, setScanResult] = useState<VolumeStreamScan | null>(null);
  const sourceRef=useRef<VolumeStreamSource|null>(null),loaderRef=useRef<VolumeRegionLoader|null>(null),generation=useRef(0);
  const pendingRef=useRef<{dataset:VolumeDataset}|null>(null);
  const pendingScanRef = useRef<PendingScan | null>(null);
  const currentDatasetRef=useRef(dataset);currentDatasetRef.current=dataset;
  useEffect(()=>()=>{generation.current++;pendingRef.current=null;pendingScanRef.current=null;loaderRef.current?.dispose();loaderRef.current=null;
    if(sourceRef.current)void window.volumeStream?.close(sourceRef.current.id);sourceRef.current=null;},[]);
  useEffect(() => window.volumeStream?.onScanProgress(progress => {
    const pending = pendingScanRef.current;
    if (!pending || pending.invalidated || pending.request.requestId !== progress.requestId ||
        pending.request.sourceId !== progress.sourceId) return;
    setScanProgress(progress.bytesRead / progress.payloadBytes);
  }), []);
  useEffect(()=>{
    if(pendingRef.current&&pendingRef.current.dataset!==dataset){loaderRef.current?.cancel();setMessage("Active Volume changed. Pending region load cancelled.");}
  },[dataset]);
  const invalidate=()=>{if(pendingRef.current){loaderRef.current?.cancel();setMessage("Region settings changed. Pending load cancelled.");}};
  const cancelScan = (reason: string) => {
    const pending = pendingScanRef.current;
    if (!pending || pending.invalidated) return;
    pending.invalidated = true;
    setScanMessage(reason);
    const { sourceId, requestId } = pending.request;
    void window.volumeStream?.cancel(sourceId, requestId).catch(() => {});
  };
  const openSource=async()=>{
    const api=window.volumeStream;if(!api)return;
    const token=++generation.current;setOpening(true);setMessage("Opening file metadata…");
    try {
      const response=await api.open();
      if(token!==generation.current){if(response.ok)void api.close(response.value.id);return;}
      if(!response.ok){setMessage(response.error);return;}
      sourceRef.current=response.value;setSource(response.value);setOrigin([0,0,0]);setComponent(0);
      setScanResult(null);setScanMessage("");
      setSize(response.value.metadata.dimensions.map(n=>Math.min(64,n)) as VolumeStreamTriple);
      setMessage("File opened. Choose a region and load it for viewing.");
    } catch(error){if(token===generation.current)setMessage(`Open failed: ${String(error)}`);}
    finally{if(token===generation.current)setOpening(false);}
  };
  const closeSource=async()=>{
    const token=++generation.current;
    loaderRef.current?.cancel();cancelScan("Whole-file scan cancelled.");
    const current=sourceRef.current;sourceRef.current=null;setSource(null);setScanResult(null);
    if(current)await window.volumeStream?.close(current.id);
    if(token===generation.current)setMessage("File closed. The loaded region remains available.");
  };
  const changeThresholds = (values: string[]) => {
    if (pendingScanRef.current) cancelScan("Thresholds changed. Whole-file scan cancelled.");
    else setScanMessage("");
    setScanResult(null);
    setThresholdTexts(values);
  };
  const thresholds = thresholdTexts.map(text => text.trim() ? Number(text) : NaN);
  const thresholdError = !thresholds.every(Number.isFinite) ? "Enter a finite value for each threshold."
    : new Set(thresholds).size !== thresholds.length ? "Threshold values must be distinct." : "";
  const scan = async () => {
    const api = window.volumeStream, current = sourceRef.current;
    if (!api || !current || pendingScanRef.current || pendingRef.current || thresholdError) return;
    const request = { sourceId: current.id, requestId: crypto.randomUUID(), component, thresholds };
    const pending: PendingScan = { request, invalidated: false };
    pendingScanRef.current = pending;
    setScanResult(null);setScanProgress(0);setScanBusy(true);setScanMessage("Scanning whole file…");
    const isCurrent = () => pendingScanRef.current === pending && !pending.invalidated && sourceRef.current?.id === current.id;
    try {
      const response = await api.scan(request);
      if (!isCurrent()) return;
      if (!response.ok) { setScanMessage(response.error); return; }
      const result = response.value;
      if (result.sourceId !== request.sourceId || result.requestId !== request.requestId ||
          result.component !== request.component || result.counts.length !== request.thresholds.length ||
          !result.counts.every((row, index) => row.threshold === request.thresholds[index]) ||
          result.versionToken !== current.versionToken) {
        setScanMessage("Whole-file scan result did not match the source or settings.");
        return;
      }
      setScanResult(result);setScanMessage("Whole-file scan complete.");
    } catch (error) {
      if (isCurrent()) setScanMessage(`Whole-file scan failed: ${String(error)}`);
    } finally {
      if (pendingScanRef.current === pending) { pendingScanRef.current = null; setScanBusy(false); }
    }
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
      <button type="button" data-testid="volume-stream-open" disabled={!window.volumeStream||opening||busy||scanBusy} onClick={()=>void openSource()}>Open streamed file…</button>
      {source&&<button type="button" onClick={()=>void closeSource()}>Close file</button>}
      {busy&&<button type="button" data-testid="volume-stream-cancel" onClick={()=>{loaderRef.current?.cancel();setMessage("Cancelling region load…");}}>Cancel load</button>}
    </div>
    {!window.volumeStream&&<span style={{fontSize:11}}>File-backed region reads are available in the desktop app.</span>}
    {source&&<>
      <div data-testid="volume-stream-source" style={{fontSize:11,overflowWrap:"anywhere"}}>{source.fileName} · {source.metadata.dimensions.join(" × ")} · {bytes(source.byteLength)} on disk</div>
      <label style={{display:"grid",gap:4,fontSize:11}}>Source component<select aria-label="Streamed Volume component" value={component} disabled={opening} onChange={event=>{
        invalidate();cancelScan("Source component changed. Whole-file scan cancelled.");setScanResult(null);setComponent(Number(event.target.value));
      }}>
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
      <button type="button" data-testid="volume-stream-load" disabled={!valid||busy||scanBusy||opening||!onLoad} onClick={()=>void load()}>Load region</button>
      <strong style={{fontSize:11}}>The Analysis inspector, isosurfaces and exports use the loaded region.</strong>
      <section aria-label="Whole-file scan" style={{display:"grid",gap:6,borderTop:"1px solid #d8e2ef",paddingTop:8,fontSize:11}}>
        {thresholdTexts.map((value, index) => (
          <div key={index} style={{display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}}>
            <label>Threshold{thresholdTexts.length > 1 ? ` ${index + 1}` : ""} ({source.metadata.valueUnits}){" "}
              <input type="number" step="any" aria-label={index === 0 ? "Whole-file scan threshold" : `Whole-file scan threshold ${index + 1}`}
                value={value} onChange={event=>changeThresholds(thresholdTexts.map((previous, i) => i === index ? event.target.value : previous))} />
            </label>
            {index > 0 && <button type="button" aria-label={`Remove threshold ${index + 1}`}
              onClick={()=>changeThresholds(thresholdTexts.filter((_, i) => i !== index))}>Remove</button>}
          </div>
        ))}
        {thresholdError && <span>{thresholdError}</span>}
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          <button type="button" disabled={thresholdTexts.length >= VOLUME_STREAM_MAX_THRESHOLDS}
            onClick={()=>changeThresholds([...thresholdTexts, ""])}>Add threshold</button>
          <button type="button" data-testid="volume-stream-scan" disabled={busy||scanBusy||opening||!!thresholdError} onClick={()=>void scan()}>Scan whole file</button>
          {scanBusy && <button type="button" data-testid="volume-stream-scan-cancel" onClick={()=>cancelScan("Whole-file scan cancelled.")}>Cancel scan</button>}
        </div>
        {scanBusy && <progress aria-label="Whole-file scan progress" max={1} value={scanProgress} style={{width:"100%"}} />}
        <div role="status" data-testid="volume-stream-scan-status">{scanMessage}</div>
        {scanResult && <div data-testid="volume-stream-scan-result">
          <div><strong>Whole-file result</strong> · {source.fileName} · Component {scanResult.component + 1} of {source.metadata.components}</div>
          <div>{source.metadata.dimensions.join(" × ")}{scanResult.counts.length === 1 &&
            ` · Threshold ${scanResult.counts[0].threshold} ${source.metadata.valueUnits}`}</div>
          <div>Finite / missing: {scanResult.finiteCount.toLocaleString()} / {scanResult.missingCount.toLocaleString()}</div>
          <div>Range: {scanResult.minimum === null ? "No finite samples" : `${scanResult.minimum} to ${scanResult.maximum} ${source.metadata.valueUnits}`}</div>
          {scanResult.counts.length === 1
            ? <div>Below / equal / above: {scanResult.counts[0].belowCount.toLocaleString()} / {scanResult.counts[0].equalCount.toLocaleString()} / {scanResult.counts[0].aboveCount.toLocaleString()}</div>
            : <div style={{overflowX:"auto"}}>
              <table aria-label="Whole-file threshold counts" style={{width:"100%",textAlign:"right"}}>
                <thead><tr><th scope="col">Threshold ({source.metadata.valueUnits})</th><th scope="col">Below</th><th scope="col">Equal</th><th scope="col">Above</th></tr></thead>
                <tbody>{scanResult.counts.map(row => (
                  <tr key={row.threshold}>
                    <th scope="row">{String(row.threshold)}</th>
                    <td>{row.belowCount.toLocaleString()}</td><td>{row.equalCount.toLocaleString()}</td><td>{row.aboveCount.toLocaleString()}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
          <details><summary>Scan provenance</summary>
            <div style={{overflowWrap:"anywhere"}}>Source version: {scanResult.versionToken}</div>
            <div>Read {scanResult.bytesRead} bytes · largest read {scanResult.maxReadBytes} bytes · voxel bytes returned 0</div>
          </details>
        </div>}
      </section>
      {dataset.streamed?.source.id===source.id&&<details style={{fontSize:11}}><summary>Loaded region read diagnostics</summary>
        <div data-testid="volume-stream-read-diagnostics">Read {dataset.streamed.bytesRead} bytes · largest read {dataset.streamed.maxReadBytes} bytes · resident scalar view {dataset.grid.scalars.byteLength} bytes.</div>
      </details>}
    </>}
    <div role="status" data-testid="volume-stream-status" style={{fontSize:11}}>{message}</div>
  </section></div>;
}
